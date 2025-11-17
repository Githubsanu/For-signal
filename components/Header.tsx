
import React from 'react';
import { HeartIcon } from './icons';

const Header: React.FC = () => {
  return (
    <header className="text-center p-4 mb-2">
      <div className="flex items-center justify-center gap-3">
        <HeartIcon className="w-8 h-8 text-pink-400" />
        <h1 className="text-4xl sm:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-pink-400 to-purple-500">
          Amore AI
        </h1>
      </div>
      <p className="text-gray-400 mt-2 text-sm sm:text-base">Your personal guide to the art of flirtation.</p>
    </header>
  );
};

export default Header;
