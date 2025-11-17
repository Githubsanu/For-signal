
import React from 'react';
import { AIPersona } from '../types';

interface PersonaSelectorProps {
  selectedPersona: AIPersona;
  onSelectPersona: (persona: AIPersona) => void;
}

const personas: { id: AIPersona; name: string, description: string }[] = [
  { id: 'Female', name: 'Amora', description: 'Your AI Girlfriend' },
  { id: 'Male', name: 'Amore', description: 'Your AI Boyfriend' },
];

const PersonaSelector: React.FC<PersonaSelectorProps> = ({ selectedPersona, onSelectPersona }) => {
  return (
    <div className="flex justify-center items-center gap-2 sm:gap-4 p-1 mb-2 bg-black/20 rounded-full border border-white/10 max-w-sm mx-auto">
      {personas.map((persona) => (
        <button
          key={persona.id}
          onClick={() => onSelectPersona(persona.id)}
          className={`flex-1 text-center px-3 py-2 rounded-full transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-500
            ${selectedPersona === persona.id
              ? 'bg-white/10 text-white shadow-sm'
              : 'text-gray-400 hover:bg-white/5'
            }`}
        >
          <span className="font-medium text-sm">{persona.name}</span>
          <span className="block text-xs opacity-70">{persona.description}</span>
        </button>
      ))}
    </div>
  );
};

export default PersonaSelector;
