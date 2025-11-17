
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { LiveSession, AIPersona } from '../types';
import { connectToLive, disconnectFromLive } from '../services/geminiService';
import { MicrophoneIcon, StopCircleIcon } from './icons';

interface VoiceInterfaceProps {
  systemInstruction: string;
  sessionRef: React.MutableRefObject<LiveSession | null>;
  personaName: string;
  aiPersona: AIPersona;
  onApiError: (error: unknown) => void;
  error: string | null;
  clearError: () => void;
  isKeyReady: boolean; // New prop
}

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;

const VoiceInterface: React.FC<VoiceInterfaceProps> = ({ systemInstruction, sessionRef, personaName, aiPersona, onApiError, error, clearError, isKeyReady }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [transcriptions, setTranscriptions] = useState<{user: string, model: string}[]>([]);
  const [currentTurn, setCurrentTurn] = useState({ user: '', model: '' });

  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const transcriptionsEndRef = useRef<HTMLDivElement>(null);
  const retryCountRef = useRef(0);


  const scrollToBottom = () => {
    transcriptionsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [transcriptions, currentTurn]);

  const stopRecordingResources = useCallback(() => {
    if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
    }
    if (processorRef.current) {
        processorRef.current.disconnect();
        processorRef.current = null;
    }
    if (sourceRef.current) {
        sourceRef.current.disconnect();
        sourceRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(console.error);
        audioContextRef.current = null;
    }
  }, []);

  const handleStopRecording = useCallback(async () => {
    setIsRecording(false);
    setIsReconnecting(false);
    retryCountRef.current = 0;
    if (sessionRef.current) {
      await disconnectFromLive(sessionRef.current);
      sessionRef.current = null;
    }
    stopRecordingResources();
  }, [sessionRef, stopRecordingResources]);

  const establishSession = useCallback(async () => {
    try {
        const { session, stream, audioContext, processor, source } = await connectToLive(
            systemInstruction, 
            aiPersona,
            (userText, modelText, isTurnComplete) => {
                if (isTurnComplete) {
                    setTranscriptions(prev => [...prev, {user: userText, model: modelText}]);
                    setCurrentTurn({ user: '', model: '' });
                } else {
                    setCurrentTurn({ user: userText, model: modelText });
                }
            },
            (e) => onApiError(e)
        );
        sessionRef.current = session;
        streamRef.current = stream;
        audioContextRef.current = audioContext;
        processorRef.current = processor;
        sourceRef.current = source;
        return true;
    } catch (e) {
        onApiError(e);
        return false;
    }
  }, [systemInstruction, aiPersona, onApiError, sessionRef]);

  const handleReconnect = useCallback(async () => {
    if (isReconnecting || retryCountRef.current >= MAX_RETRIES) {
      if (retryCountRef.current >= MAX_RETRIES) {
        onApiError(new Error("I'm so sorry, I couldn't re-establish our connection. Please try starting a new chat."));
        handleStopRecording();
      }
      return;
    }

    setIsReconnecting(true);
    retryCountRef.current += 1;

    if (sessionRef.current) {
      await disconnectFromLive(sessionRef.current);
      sessionRef.current = null;
    }
    stopRecordingResources();

    await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));

    const success = await establishSession();

    if (success) {
      setIsReconnecting(false);
      retryCountRef.current = 0;
      clearError();
    }
  }, [isReconnecting, onApiError, handleStopRecording, sessionRef, stopRecordingResources, establishSession, clearError]);

  useEffect(() => {
    const isConnectionLostError = error?.includes('our connection was lost unexpectedly');
    
    if (error && isRecording) {
      if (isConnectionLostError) {
        handleReconnect();
      } else {
        handleStopRecording();
      }
    }
  }, [error, isRecording, handleStopRecording, handleReconnect]);


  const handleStartRecording = async () => {
    if (!isKeyReady) {
      onApiError(new Error("Cannot start voice chat: API Key is not configured."));
      return;
    }

    setIsRecording(true);
    setTranscriptions([]);
    setCurrentTurn({ user: '', model: '' });
    retryCountRef.current = 0;
    clearError();

    const success = await establishSession();
    if (!success) {
        setIsRecording(false);
        stopRecordingResources();
    }
  };

  useEffect(() => {
    return () => {
      if (sessionRef.current) {
        disconnectFromLive(sessionRef.current);
      }
      stopRecordingResources();
    };
  }, [sessionRef, stopRecordingResources]);
  
  return (
    <div className="flex flex-col h-full p-4 items-center justify-center text-center">
      <div className="flex-1 overflow-y-auto w-full max-w-2xl p-2 pr-4 space-y-6">
        {transcriptions.map((turn, index) => (
          <div key={index} className="space-y-2 text-left animate-fade-in">
            <p><strong className="text-gray-400 font-medium">You:</strong> <span className="text-white">{turn.user}</span></p>
            <p><strong className="text-pink-400 font-medium">{personaName}:</strong> <span className="text-white">{turn.model}</span></p>
          </div>
        ))}
        {(currentTurn.user || currentTurn.model) && (
           <div className="space-y-2 text-left">
            {currentTurn.user && <p><strong className="text-gray-400 font-medium">You:</strong> <em className="text-gray-300">{currentTurn.user}</em></p>}
            {currentTurn.model && <p><strong className="text-pink-400 font-medium">{personaName}:</strong> <em className="text-gray-300">{currentTurn.model}</em></p>}
          </div>
        )}
         {transcriptions.length === 0 && !currentTurn.user && !currentTurn.model && !isRecording && (
          <div className="text-gray-400 flex flex-col items-center justify-center h-full">
            <MicrophoneIcon className="w-16 h-16 mb-4 text-gray-500" />
            <p className="text-lg">{isKeyReady ? "Ready to hear my voice? Press the button and let's talk." : "Please configure your API Key to start voice chat."}</p>
            {isKeyReady && <p className="text-sm">I'll respond to you in real-time.</p>}
          </div>
        )}
        <div ref={transcriptionsEndRef} />
      </div>

      <div className="mt-4 flex flex-col items-center">
        {isReconnecting && (
            <p className="text-yellow-300 mb-4 animate-pulse">
                Connection interrupted. Trying to reconnect you, my love...
            </p>
        )}
        {!isRecording ? (
          <button
            onClick={handleStartRecording}
            className="flex items-center gap-3 px-6 py-3 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 text-white font-bold text-lg hover:opacity-90 transition-all transform hover:scale-105 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Start Voice Chat"
            disabled={!isKeyReady}
          >
            <MicrophoneIcon className="w-6 h-6" />
            Start Voice Chat
          </button>
        ) : (
          <button
            onClick={handleStopRecording}
            className="flex items-center gap-3 px-6 py-3 rounded-full bg-red-600 text-white font-bold text-lg hover:bg-red-700 transition-all transform hover:scale-105 shadow-lg"
            aria-label="Stop Voice Chat"
          >
            <StopCircleIcon className="w-6 h-6" />
            Stop Chat
          </button>
        )}
        {error && !isReconnecting && <p className="text-red-400 mt-4 text-sm bg-red-900/50 px-3 py-1 rounded">{error}</p>}
      </div>
    </div>
  );
};

export default VoiceInterface;
