import React from 'react';
import { useNavigate } from 'react-router-dom';
import { BotMessageSquare } from 'lucide-react';

interface FloatingAIButtonProps {
  hidden?: boolean;
}

export const FloatingAIButton: React.FC<FloatingAIButtonProps> = ({ hidden = false }) => {
  const navigate = useNavigate();

  if (hidden) return null;

  return (
    <button
      type="button"
      className="ss-fab-ai"
      onClick={() => navigate('/asha/assistant')}
      aria-label="Open AI Health Assistant"
      title="Ask AI Assistant"
    >
      <span className="ss-fab-ai-icon" aria-hidden="true">
        <BotMessageSquare size={20} />
      </span>
      <span className="ss-fab-ai-label">Ask AI</span>
    </button>
  );
};
