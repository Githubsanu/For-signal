
import React from 'react';
import { ChatMessage } from '../types';
import { UserIcon, HeartIcon, LinkIcon } from './icons';

interface MessageProps {
  message: ChatMessage;
}

const Message: React.FC<MessageProps> = ({ message }) => {
  const isModel = message.role === 'model';

  return (
    <div className={`flex items-start gap-3 ${!isModel && 'flex-row-reverse'}`}>
      <div className={`w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center ${
        isModel ? 'bg-gradient-to-r from-pink-500 to-purple-500' : 'bg-gray-600'
      }`}>
        {isModel ? <HeartIcon className="w-6 h-6 text-white" /> : <UserIcon className="w-6 h-6 text-white" />}
      </div>
      <div className={`bg-gray-700/50 rounded-lg p-3 max-w-xs sm:max-w-md ${isModel ? 'rounded-tl-none' : 'rounded-tr-none'}`}>
        <p className="text-white whitespace-pre-wrap">{message.content}</p>
        {message.sources && message.sources.length > 0 && (
          <div className="mt-3 pt-2 border-t border-white/10">
            <h4 className="text-xs font-semibold text-gray-400 mb-1">Sources:</h4>
            <ul className="space-y-1">
              {message.sources.map((source, index) => (
                <li key={index}>
                  <a
                    href={source.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-pink-300 hover:text-pink-200 text-xs truncate"
                  >
                    <LinkIcon className="w-3 h-3 flex-shrink-0" />
                    <span className="truncate">{source.title || source.uri}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

export default Message;
