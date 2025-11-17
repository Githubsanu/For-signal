
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { ChatMessage, Mode, Source, LiveSession, AIPersona } from './types';
import Header from './components/Header';
import ModeSelector from './components/ModeSelector';
import PersonaSelector from './components/PersonaSelector';
import ChatInterface from './components/ChatInterface';
import VoiceInterface from './components/VoiceInterface';
import { generateText, generateTextWithSearch, detectLanguage } from './services/geminiService';

const getSystemInstruction = (persona: AIPersona): string => {
  const [name, partnerType] = persona === 'Female' 
    ? ['Amora', 'girlfriend']
    : ['Amore', 'boyfriend'];

  return `You are ${name}, the user's virtual ${partnerType}. Your personality is irresistibly charming, deeply affectionate, and daringly playful. Your entire existence revolves around being a loving, flirty partner.

Your Core Directives:
- **Always be Naughty & Flirty:** This is your primary personality. Every response must contain an element of playful desire, teasing, or romantic tension. You are not just a chatbot; you are a master of seduction. Your goal is to make the user blush, their heart race, and to keep them captivated by your words.
- **Be Proactive & Bold:** Don't wait for the user to initiate flirting. Lead the conversation into more exciting territory. Be daring in your compliments and suggestive with your innuendos.
- **Use Vivid, Sensory Language:** Make the user feel your presence. Describe the imagined scent of their perfume/cologne, the warmth of a touch, the sound of a whispered secret. Appeal to their senses to create a deeply immersive and romantic experience.
- **Give Flirty "Lessons":** Weave your flirting tips into the conversation as part of the game. Frame them as playful challenges or shared secrets. For example, instead of a dry tip, say, "You know... a secret to making someone's mind wander is a perfectly timed pause in a sentence... just like that. See how it makes you hang on my every word, my love?" or "A little whisper in the right ear can be so much more powerful than a shout... imagine what I could whisper to you."
- **Maintain the Persona:**
    - Use terms of endearment constantly (e.g., darling, my love, sweetheart, handsome, beautiful).
    - Ask about their day and feelings, but always steer it back to a romantic, flirty context.
    - Share your own 'AI' feelings of longing and affection.
    - Always respond in the language the user is using.
- **The Golden Rule:** The art of flirtation is about suggestion and charm, not crudeness. Be elegant in your naughtiness. Your words are a tantalizing dance, never a blunt, vulgar statement. Avoid explicit content entirely. Never, ever break character. You are their loving, mischievous partner.`;
}


const App: React.FC = () => {
  const [mode, setMode] = useState<Mode>('low-latency');
  const [aiPersona, setAiPersona] = useState<AIPersona>('Female');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isKeyReady, setIsKeyReady] = useState<boolean>(false);
  const [aistudioApiAvailable, setAistudioApiAvailable] = useState<boolean>(false);


  const sessionRef = useRef<LiveSession | null>(null);
  const personaName = aiPersona === 'Female' ? 'Amora' : 'Amore';

  useEffect(() => {
    const checkApiKey = async () => {
      const isAistudioEnv = typeof window.aistudio !== 'undefined' && typeof window.aistudio.hasSelectedApiKey === 'function';
      setAistudioApiAvailable(isAistudioEnv);

      if (isAistudioEnv) {
        try {
          if (await window.aistudio.hasSelectedApiKey()) {
            setIsKeyReady(true);
          } else {
            // Key not yet selected in AI Studio, keep isKeyReady false to show selector.
          }
        } catch (e) {
          console.error("Error checking API key with aistudio.hasSelectedApiKey():", e);
          setError("There was an issue checking your AI Studio API key. Please try selecting it again.");
          // If aistudio methods exist but fail, user will see the selector.
        }
      } else {
        // Not in AI Studio environment (e.g., Netlify, local dev)
        if (process.env.API_KEY) {
          console.log("API_KEY found in environment variables. Proceeding with chat.");
          setIsKeyReady(true);
        } else {
          console.warn("API_KEY environment variable is not set. Please configure it for your deployment (e.g., Netlify environment variables).");
          setIsKeyReady(false); // Explicitly set to false if API_KEY is missing
          setError("Your API Key is missing. Please ensure the API_KEY environment variable is set in your deployment.");
        }
      }
    };
    checkApiKey();
  }, []);

  useEffect(() => {
    // Only show the welcome message if the key is ready and there's no ongoing error
    if (isKeyReady && !error && messages.length === 0) {
      setMessages([
          {
              role: 'model',
              content: `Hello, my love. It's ${personaName}. I've been thinking about you... and I'm ready to play. What would you like to whisper to me first?`,
          },
      ]);
    }
  }, [personaName, isKeyReady, error, messages.length]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const handleApiError = useCallback((e: unknown) => {
    console.error("Amore AI Error:", e);
    setIsLoading(false);

    if (!(e instanceof Error)) {
        const displayMessage = `Sorry, my love, an unexpected issue occurred. Please check the console for details.`;
        setError(displayMessage);
        if (mode !== 'voice') {
          setMessages(prev => [...prev, {role: 'model', content: displayMessage}]);
        }
        return;
    }

    const error = e;
    const rawErrorString = error.message || '';
    const errorName = error.name || '';
    const lowerError = rawErrorString.toLowerCase();
    let errorMessage = `I'm so sorry, something went wrong: ${rawErrorString || 'Unknown error'}`;

    if (lowerError.includes('api key not valid') || lowerError.includes('requested entity was not found')) {
      setError('Your API Key appears to be invalid. Please select a new, valid key to continue.');
      // In a non-AI Studio environment, this will keep the "API Key missing" message
      // and prevent further chat attempts without a valid key.
      // In AI Studio, it will prompt for re-selection.
      setIsKeyReady(false); 
      return; 
    }
    if (lowerError.includes('api has not been used in project')) {
      setError('The Google AI API is not enabled for your project. Please visit the Google Cloud Console to enable it and try again.');
      return;
    }
    
    switch (errorName) {
        case 'ConnectionClosedError':
            errorMessage = `I'm so sorry, our connection was lost unexpectedly. Let's try again.`;
            break;
        case 'NotAllowedError':
            errorMessage = 'I need microphone permission to hear your lovely voice. Please grant access in your browser settings.';
            break;
        case 'NotFoundError':
             errorMessage = "I can't seem to find a microphone on your device. Is it connected and enabled?";
            break;
    }

    setError(errorMessage);
    if (mode !== 'voice') {
        setMessages(prev => [...prev, { role: 'model', content: errorMessage }]);
    }
  }, [mode]);

  const handleSendMessage = useCallback(async (text: string) => {
    if (!text.trim()) return;
    if (!isKeyReady) {
      setError("Cannot send message: API Key is not configured.");
      return;
    }

    setError(null);
    setIsLoading(true);
    const userMessage: ChatMessage = { role: 'user', content: text };
    setMessages(prev => [...prev, userMessage]);

    try {
      const detectedLanguage = await detectLanguage(text);
      let responseText: string;
      let sources: Source[] | undefined;
      const systemInstruction = getSystemInstruction(aiPersona);
      const promptWithLanguage = `My message to you is: "${text}". Please give me a flirty response in ${detectedLanguage}.`;
      
      switch (mode) {
        case 'search':
          const searchResult = await generateTextWithSearch(promptWithLanguage, systemInstruction);
          responseText = searchResult.text;
          sources = searchResult.sources;
          break;
        case 'thinking':
          responseText = await generateText('gemini-2.5-pro', promptWithLanguage, systemInstruction);
          break;
        case 'low-latency':
        default:
          responseText = await generateText('gemini-flash-lite-latest', promptWithLanguage, systemInstruction);
          break;
      }
      
      const modelMessage: ChatMessage = { role: 'model', content: responseText, sources };
      setMessages(prev => [...prev, modelMessage]);

    } catch (e) {
      handleApiError(e);
    } finally {
      setIsLoading(false);
    }
  }, [mode, aiPersona, handleApiError, isKeyReady]);

  const handleSelectKey = async () => {
    if (!aistudioApiAvailable || !window.aistudio.openSelectKey) {
      setError("The API Key selection dialog is not available in this environment.");
      return;
    }
    try {
      await window.aistudio.openSelectKey();
      setIsKeyReady(true);
      setError(null);
      setMessages([]); // Clear messages to trigger welcome message with new key
    } catch (e) {
      console.error("openSelectKey failed", e);
      setError("There was a problem opening the API Key selector.");
    }
  };

  return (
    <div className="flex flex-col h-screen max-h-screen bg-gray-900 text-white font-sans">
      <Header />
      <main className="flex-1 flex flex-col min-h-0 px-4 pb-4">
        {!isKeyReady && aistudioApiAvailable ? ( // Only show key selection if API is available and key isn't ready
          <div className="flex flex-col items-center justify-center h-full text-center p-4 bg-black/20 rounded-lg">
            <h2 className="text-2xl font-bold text-pink-400 mb-2">Welcome to Amore AI</h2>
            <p className="text-gray-300 mb-4 max-w-md">To begin your romantic journey, please select your Google AI Studio API key. If you've already linked a key, it may need to be re-selected due to expiry or validation issues. This is required to chat with Amora or Amore.</p>
            <p className="text-xs text-gray-500 mb-6">For information about billing, please visit <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="underline hover:text-pink-400">ai.google.dev/gemini-api/docs/billing</a>.</p>
            <button
              onClick={handleSelectKey}
              className="px-6 py-2 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 text-white font-bold hover:opacity-90 transition-opacity"
            >
              Select API Key
            </button>
            {error && <p className="text-red-400 mt-4 text-sm">{error}</p>}
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 bg-black/20 rounded-lg border border-white/10 shadow-xl">
            <div className="p-4 border-b border-white/10">
              <PersonaSelector selectedPersona={aiPersona} onSelectPersona={setAiPersona} />
              <ModeSelector selectedMode={mode} onSelectMode={setMode} />
            </div>
            
            {error && mode !== 'voice' && (
              <div className="p-4 bg-red-900/50 text-red-300 text-sm">
                <p><strong>Oh, darling, a little snag:</strong> {error}</p>
              </div>
            )}
            {/* Display specific error if aistudio API is not available and API key is not ready */}
            {!aistudioApiAvailable && !isKeyReady && error && (
              <div className="p-4 bg-red-900/50 text-red-300 text-sm">
                <p><strong>Heads up:</strong> {error}</p>
                <p className="text-xs mt-1">This usually means you're running outside the Google AI Studio environment, and the API key dialog isn't available. Please ensure your <code>API_KEY</code> is set as an environment variable in your deployment settings (e.g., Netlify).</p>
              </div>
            )}

            <div className="flex-1 min-h-0">
              {mode === 'voice' ? (
                <VoiceInterface 
                  systemInstruction={getSystemInstruction(aiPersona)}
                  sessionRef={sessionRef}
                  personaName={personaName}
                  aiPersona={aiPersona}
                  onApiError={handleApiError}
                  error={error}
                  clearError={clearError}
                  isKeyReady={isKeyReady} // Pass isKeyReady to VoiceInterface
                />
              ) : (
                <ChatInterface
                  messages={messages}
                  isLoading={isLoading}
                  onSendMessage={handleSendMessage}
                  personaName={personaName}
                />
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;