
import React from 'react';
import { Mode } from '../types';
import { BoltIcon, BrainIcon, MagnifyingGlassIcon, MicrophoneIcon } from './icons';

interface ModeSelectorProps {
  selectedMode: Mode;
  onSelectMode: (mode: Mode) => void;
}

const modes: { id: Mode; name: string; icon: React.FC<React.SVGProps<SVGSVGElement>>; description: string }[] = [
  { id: 'low-latency', name: 'Quick Chat', icon: BoltIcon, description: 'Fast, witty replies.' },
  { id: 'thinking', name: 'Deep Dive', icon: BrainIcon, description: 'In-depth advice.' },
  { id: 'search', name: 'Fresh Ideas', icon: MagnifyingGlassIcon, description: 'Up-to-date topics.' },
  { id: 'voice', name: 'Voice Flirt', icon: MicrophoneIcon, description: 'Practice live.' },
];

const ModeSelector: React.FC<ModeSelectorProps> = ({ selectedMode, onSelectMode }) => {
  return (
    <div className="flex justify-center items-center gap-2 sm:gap-4 p-2 mb-4 bg-black/20 rounded-full border border-white/10 max-w-md mx-auto">
      {modes.map((mode) => (
        <button
          key={mode.id}
          onClick={() => onSelectMode(mode.id)}
          className={`flex-1 group relative flex flex-col sm:flex-row items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-medium rounded-full transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900
            ${selectedMode === mode.id
              ? 'bg-gradient-to-r from-pink-500 to-purple-600 text-white shadow-lg'
              : 'text-gray-300 hover:bg-white/10'
            }`}
        >
          <mode.icon className="w-5 h-5" />
          <span className="hidden sm:inline">{mode.name}</span>
           <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 w-max px-2 py-1 bg-gray-800 text-white text-xs rounded-md opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
            {mode.description}
          </span>
        </button>
      ))}
    </div>
  );
};

export default ModeSelector;
