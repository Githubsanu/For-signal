import { GoogleGenAI, GenerateContentResponse, LiveServerMessage, Modality, Blob, GenerateContentParameters, LiveSession } from '@google/genai';
import { Source, AIPersona } from '../types';
import { createBlob, decode, decodeAudioData } from '../utils/audioUtils';

if (!process.env.API_KEY) {
  // This check is more of a build-time safeguard.
  // The app will handle runtime key issues via the selection flow.
  // When deploying to Netlify, ensure API_KEY is set as an environment variable in Netlify settings.
  console.warn("API_KEY environment variable not set at build time.");
}

const getAiClient = () => new GoogleGenAI({ apiKey: process.env.API_KEY });

export async function detectLanguage(text: string): Promise<string> {
    if (!text.trim()) return 'English'; // Default if text is empty
    try {
        const ai = getAiClient();
        const response: GenerateContentResponse = await ai.models.generateContent({
            model: 'gemini-flash-lite-latest',
            contents: `Detect the language of the following text. Respond with only the name of the language (e.g., "Spanish", "Japanese"). Text: "${text}"`,
            config: {
                temperature: 0,
            }
        });
        const language = response.text.trim();
        // Basic validation: if it's too long or empty, it's not a language name.
        if (language && language.length < 30) {
            return language;
        }
        return 'English'; // Fallback
    } catch (error) {
        console.error("Language detection failed:", error);
        return 'English'; // Fallback on error
    }
}

export async function generateText(
  model: 'gemini-flash-lite-latest' | 'gemini-2.5-pro', 
  prompt: string, 
  systemInstruction: string, 
  config?: GenerateContentParameters['config']
): Promise<string> {
    const ai = getAiClient();
    const response: GenerateContentResponse = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
            ...config,
            systemInstruction
        }
    });
    return response.text;
}

export async function generateTextWithSearch(prompt: string, systemInstruction: string): Promise<{ text: string; sources: Source[] }> {
    const ai = getAiClient();
    const response: GenerateContentResponse = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
            tools: [{ googleSearch: {} }],
            systemInstruction
        }
    });

    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const sources: Source[] = groundingChunks
        .map((chunk: any) => ({
            uri: chunk.web?.uri || '',
            title: chunk.web?.title || 'Untitled',
        }))
        .filter((source: Source) => source.uri);

    return { text: response.text, sources };
}


// --- Live API Service ---

let currentInputTranscription = '';
let currentOutputTranscription = '';
let nextStartTime = 0;
let outputAudioContext: AudioContext | null = null;
const sources = new Set<AudioBufferSourceNode>();

export async function connectToLive(
    systemInstruction: string,
    aiPersona: AIPersona,
    onTranscriptionUpdate: (user: string, model: string, isTurnComplete: boolean) => void,
    onError: (error: Error) => void
): Promise<{
    session: LiveSession,
    stream: MediaStream,
    audioContext: AudioContext,
    processor: ScriptProcessorNode,
    source: MediaStreamAudioSourceNode
}> {
    const ai = getAiClient();
    
    // Reset state for new session
    currentInputTranscription = '';
    currentOutputTranscription = '';
    nextStartTime = 0;
    sources.clear();
    if(outputAudioContext && outputAudioContext.state !== 'closed') {
        await outputAudioContext.close();
    }
    outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    const outputNode = outputAudioContext.createGain();
    outputNode.connect(outputAudioContext.destination);

    const inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    // Kore has a warm, clear female tone. Charon is a deep, resonant male voice.
    const voiceName = aiPersona === 'Female' ? 'Kore' : 'Charon';

    const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
            onopen: () => { console.debug('Live session opened.'); },
            onmessage: async (message: LiveServerMessage) => {
                // Handle transcriptions
                if (message.serverContent?.inputTranscription) {
                    currentInputTranscription += message.serverContent.inputTranscription.text;
                    onTranscriptionUpdate(currentInputTranscription, currentOutputTranscription, false);
                }
                if (message.serverContent?.outputTranscription) {
                    currentOutputTranscription += message.serverContent.outputTranscription.text;
                    onTranscriptionUpdate(currentInputTranscription, currentOutputTranscription, false);
                }
                if(message.serverContent?.turnComplete) {
                    onTranscriptionUpdate(currentInputTranscription, currentOutputTranscription, true);
                    currentInputTranscription = '';
                    currentOutputTranscription = '';
                }

                // Handle audio output
                const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
                if (base64Audio && outputAudioContext) {
                    nextStartTime = Math.max(nextStartTime, outputAudioContext.currentTime);
                    const audioBuffer = await decodeAudioData(decode(base64Audio), outputAudioContext, 24000, 1);
                    const source = outputAudioContext.createBufferSource();
                    source.buffer = audioBuffer;
                    source.connect(outputNode);
                    source.addEventListener('ended', () => { sources.delete(source); });
                    source.start(nextStartTime);
                    nextStartTime += audioBuffer.duration;
                    sources.add(source);
                }

                if (message.serverContent?.interrupted) {
                    for (const source of sources.values()) {
                        source.stop();
                        sources.delete(source);
                    }
                    nextStartTime = 0;
                }
            },
            onerror: (e: Event) => {
                console.error('Live session error:', e);
                let err: Error;
                const potentialError = (e as any).error;

                if (potentialError instanceof Error) {
                    // Best case: The event contains a proper Error object.
                    err = potentialError;
                } else if (potentialError) {
                    // Case: The `error` property is something else (e.g., a string).
                    err = new Error(String(potentialError));
                } else if ('message' in e && (e as any).message) {
                    // Case: The event itself has a message property (like ErrorEvent).
                    err = new Error((e as any).message);
                } else {
                    // Fallback: The event is uninformative. Treat as a connection loss.
                    err = new Error('Our connection was lost unexpectedly. Please try again.');
                    err.name = 'ConnectionClosedError';
                }
                onError(err);
            },
            onclose: (e: CloseEvent) => { 
                console.debug('Live session closed.', e);
                if (!e.wasClean) {
                    const error = new Error('Our connection was lost unexpectedly. Please try again.');
                    error.name = 'ConnectionClosedError';
                    onError(error);
                }
             },
        },
        config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
            systemInstruction: systemInstruction,
            inputAudioTranscription: {},
            outputAudioTranscription: {},
        },
    });

    const source = inputAudioContext.createMediaStreamSource(stream);
    const processor = inputAudioContext.createScriptProcessor(4096, 1, 1);
    
    processor.onaudioprocess = (audioProcessingEvent) => {
        const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
        const pcmBlob: Blob = createBlob(inputData);
        sessionPromise.then((session) => {
            session.sendRealtimeInput({ media: pcmBlob });
        }).catch(e => {
            console.error("Failed to send audio data:", e);
            onError(e instanceof Error ? e : new Error('Failed to send audio data'));
        });
    };

    source.connect(processor);
    processor.connect(inputAudioContext.destination);

    const session = await sessionPromise;
    return { session, stream, audioContext: inputAudioContext, processor, source };
}

export async function disconnectFromLive(session: LiveSession) {
    if (session) {
       session.close();
    }
    sources.forEach(source => source.stop());
    sources.clear();
    if (outputAudioContext && outputAudioContext.state !== 'closed') {
        await outputAudioContext.close();
        outputAudioContext = null;
    }
}