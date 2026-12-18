import React from 'react';
import { MessageSquare } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { t } from '../../i18n/strings';

interface FloatingAskAiButtonProps {
  hidden?: boolean;
}

/**
 * Floating Ask AI launcher anchored above the bottom-right "More" navigation item.
 * Opens the canonical /asha/assistant screen without duplicating AI logic.
 */
export const FloatingAskAiButton: React.FC<FloatingAskAiButtonProps> = ({ hidden = false }) => {
  const navigate = useNavigate();

  if (hidden) return null;

  return (
    <button
      type="button"
      className="ss-ask-ai-fab"
      data-testid="floating-ask-ai-btn"
      aria-label={t('nav.askAi')}
      onClick={() => navigate('/asha/assistant')}
    >
      <MessageSquare size={18} strokeWidth={2} aria-hidden="true" />
      <span>{t('nav.askAi')}</span>
    </button>
  );
};
