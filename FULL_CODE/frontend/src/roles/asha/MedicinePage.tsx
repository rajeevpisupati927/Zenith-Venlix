import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Droplets,
  Flame,
  Languages,
  Pill,
  Search,
  ShieldAlert,
  Sparkles,
  Thermometer,
  Wind,
} from 'lucide-react';
import { Card, SectionHeader, StatusChip } from '../../components/common';
import {
  loadSavedMedicineLang,
  MEDICINE_LANG_OPTIONS,
  MEDICINE_TOPICS,
  MEDICINE_UI_LABELS,
  MedicineLang,
  MedicineTopic,
  resolveLocalizedText,
  saveMedicineLang,
} from '../../data_engine/medicineReference';
import {
  LOW_RISK_CASES,
  LOW_RISK_SAFETY_NOTE,
  LOW_RISK_UI_LABELS,
} from '../../data_engine/lowRiskCases';

function TopicIcon({ iconKey, size = 20 }: { iconKey: MedicineTopic['iconKey']; size?: number }) {
  switch (iconKey) {
    case 'fever':
      return <Thermometer size={size} strokeWidth={1.75} />;
    case 'cough':
      return <Wind size={size} strokeWidth={1.75} />;
    case 'cold':
      return <Droplets size={size} strokeWidth={1.75} />;
    case 'diarrhoea':
      return <Droplets size={size} strokeWidth={1.75} />;
    case 'headache':
      return <Sparkles size={size} strokeWidth={1.75} />;
    case 'acidity':
      return <Flame size={size} strokeWidth={1.75} />;
  }
}

export const MedicinePage: React.FC = () => {
  const [lang, setLang] = useState<MedicineLang>(() => loadSavedMedicineLang());
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<MedicineTopic['id'] | null>(null);
  const [expandedLowRiskId, setExpandedLowRiskId] = useState<string | null>(null);

  const handleLanguageChange = (nextLang: MedicineLang) => {
    setLang(nextLang);
    saveMedicineLang(nextLang);
  };

  const filteredTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MEDICINE_TOPICS;
    return MEDICINE_TOPICS.filter((topic) => {
      const haystack = [
        topic.title.en,
        topic.title.hinglish ?? '',
        topic.title.hi ?? '',
        topic.shortDescription.en,
        topic.shortDescription.hinglish ?? '',
        topic.shortDescription.hi ?? '',
        ...topic.searchKeywords,
        ...topic.medicines.map((m) => m.medicineId),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query]);

  return (
    <div className="ss-page-stack" data-testid="medicine-list-view">
      <Card
        padding={12}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <Pill size={18} strokeWidth={1.75} style={{ color: 'var(--ai-accent)', flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-heading)' }}>
              {resolveLocalizedText(MEDICINE_UI_LABELS.screenTitle, lang)}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {resolveLocalizedText(MEDICINE_UI_LABELS.screenSubtitle, lang)}
            </div>
          </div>
        </div>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12.5,
            fontWeight: 600,
            color: 'var(--text-secondary)',
          }}
        >
          <Languages size={15} aria-hidden="true" />
          <span>{resolveLocalizedText(MEDICINE_UI_LABELS.languageLabel, lang)}</span>
          <select
            aria-label={resolveLocalizedText(MEDICINE_UI_LABELS.languageLabel, lang)}
            data-testid="medicine-language-select"
            value={lang}
            onChange={(e) => handleLanguageChange(e.target.value as MedicineLang)}
            className="ss-input"
            style={{
              width: 'auto',
              minHeight: 36,
              padding: '6px 10px',
              fontSize: 12.5,
              fontWeight: 600,
            }}
          >
            {MEDICINE_LANG_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </Card>

      <div
        role="note"
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 9,
          padding: '10px 12px',
          borderRadius: 'var(--radius-control)',
          border: '1px solid var(--accent-soft-border)',
          background: 'var(--accent-gradient-soft)',
          fontSize: 12,
          lineHeight: 1.45,
          color: 'var(--text-secondary)',
        }}
      >
        <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1, color: 'var(--text-heading)' }} />
        <span>{resolveLocalizedText(MEDICINE_UI_LABELS.safetyBanner, lang)}</span>
      </div>

      <div style={{ position: 'relative' }}>
        <Search
          size={16}
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: 12,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-muted)',
            pointerEvents: 'none',
          }}
        />
        <input
          type="search"
          className="ss-input"
          data-testid="medicine-search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={resolveLocalizedText(MEDICINE_UI_LABELS.searchPlaceholder, lang)}
          aria-label={resolveLocalizedText(MEDICINE_UI_LABELS.searchPlaceholder, lang)}
          style={{ paddingLeft: 36 }}
        />
      </div>

      {filteredTopics.length === 0 ? (
        <Card padding={18}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center' }}>
            {resolveLocalizedText(MEDICINE_UI_LABELS.noSearchResults, lang)}
          </div>
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filteredTopics.map((topic) => {
            const isOpen = expandedId === topic.id;
            return (
              <Card key={topic.id} padding={0} style={{ overflow: 'hidden' }}>
                <button
                  type="button"
                  data-testid={`medicine-card-${topic.id}`}
                  aria-expanded={isOpen}
                  onClick={() => setExpandedId(isOpen ? null : topic.id)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: 14,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 'var(--radius-control)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'var(--bg-surface-muted)',
                        color: 'var(--text-heading)',
                        flexShrink: 0,
                      }}
                    >
                      <TopicIcon iconKey={topic.iconKey} size={18} />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-heading)' }}>
                        {resolveLocalizedText(topic.title, lang)}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                        {resolveLocalizedText(topic.shortDescription, lang)}
                      </div>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp size={18} style={{ color: 'var(--text-muted)', flexShrink: 0 }} aria-hidden="true" />
                  ) : (
                    <ChevronDown size={18} style={{ color: 'var(--text-muted)', flexShrink: 0 }} aria-hidden="true" />
                  )}
                </button>

                {isOpen && (
                  <div
                    data-testid={`medicine-inline-${topic.id}`}
                    style={{
                      padding: '0 14px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      borderTop: '1px solid var(--border-subtle)',
                      paddingTop: 12,
                    }}
                  >
                    {topic.medicines.map((med) => (
                      <div
                        key={med.medicineId}
                        style={{
                          padding: 12,
                          borderRadius: 'var(--radius-control)',
                          background: 'var(--bg-surface-muted)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          fontSize: 13,
                          lineHeight: 1.45,
                        }}
                      >
                        <div>
                          <strong style={{ color: 'var(--text-heading)' }}>
                            {resolveLocalizedText(MEDICINE_UI_LABELS.lblMedicineName, lang)}:
                          </strong>{' '}
                          <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                            {resolveLocalizedText(med.name, lang)}
                          </span>
                        </div>
                        <div>
                          <strong style={{ color: 'var(--text-heading)' }}>
                            {resolveLocalizedText(MEDICINE_UI_LABELS.lblDosage, lang)}:
                          </strong>{' '}
                          <span style={{ color: 'var(--text-secondary)' }}>
                            {resolveLocalizedText(med.dosage, lang)}
                          </span>
                        </div>
                        <div>
                          <strong style={{ color: 'var(--text-heading)' }}>
                            {resolveLocalizedText(MEDICINE_UI_LABELS.lblPerDay, lang)}:
                          </strong>{' '}
                          <span style={{ color: 'var(--text-secondary)' }}>
                            {resolveLocalizedText(med.perDay, lang)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Static Low Risk Section (after general medicine topic cards) */}
      <section aria-label="Low Risk" data-testid="low-risk-section" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SectionHeader
          title={resolveLocalizedText(LOW_RISK_UI_LABELS.sectionTitle, lang)}
        />

        <div
          role="note"
          data-testid="low-risk-safety-note"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            padding: '9px 12px',
            borderRadius: 'var(--radius-control)',
            border: '1px solid var(--warn-border)',
            background: 'var(--warn-bg)',
            fontSize: 12,
            lineHeight: 1.45,
            color: 'var(--warn-text)',
          }}
        >
          <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>{resolveLocalizedText(LOW_RISK_SAFETY_NOTE, lang)}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {LOW_RISK_CASES.map((item) => {
            const isOpen = expandedLowRiskId === item.id;
            return (
              <Card key={item.id} padding={0} style={{ overflow: 'hidden' }}>
                <button
                  type="button"
                  data-testid={`low-risk-card-${item.id}`}
                  aria-expanded={isOpen}
                  onClick={() => setExpandedLowRiskId(isOpen ? null : item.id)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, width: '100%' }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-heading)' }}>
                      {resolveLocalizedText(item.title, lang)}
                    </span>
                    {isOpen ? (
                      <ChevronUp size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} aria-hidden="true" />
                    )}
                  </div>

                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {resolveLocalizedText(item.briefDescription, lang)}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, width: '100%' }}>
                    <StatusChip variant="success">
                      {resolveLocalizedText(LOW_RISK_UI_LABELS.badgeLabel, lang)}
                    </StatusChip>
                    <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>
                      {item.citedSectionIds.join(', ')}
                    </span>
                  </div>
                </button>

                {isOpen && (
                  <div
                    data-testid={`low-risk-detail-${item.id}`}
                    style={{
                      padding: '12px 14px 14px',
                      borderTop: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      fontSize: 12.5,
                      lineHeight: 1.5,
                    }}
                  >
                    <div>
                      <strong style={{ color: 'var(--text-heading)' }}>
                        {resolveLocalizedText(LOW_RISK_UI_LABELS.lblCaseDescribes, lang)}:
                      </strong>
                      <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
                        {resolveLocalizedText(item.caseDescription, lang)}
                      </div>
                    </div>

                    <div>
                      <strong style={{ color: 'var(--text-heading)' }}>
                        {resolveLocalizedText(LOW_RISK_UI_LABELS.lblCareInstructions, lang)}:
                      </strong>
                      <ul style={{ margin: '4px 0 0', paddingLeft: 18, color: 'var(--text-secondary)' }}>
                        {item.careInstructions.map((inst, idx) => (
                          <li key={idx}>{resolveLocalizedText(inst, lang)}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <strong style={{ color: 'var(--text-heading)' }}>
                        {resolveLocalizedText(LOW_RISK_UI_LABELS.lblPrecautions, lang)}:
                      </strong>
                      <ul style={{ margin: '4px 0 0', paddingLeft: 18, color: 'var(--text-secondary)' }}>
                        {item.precautions.map((prec, idx) => (
                          <li key={idx}>{resolveLocalizedText(prec, lang)}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <strong style={{ color: 'var(--text-heading)' }}>
                        {resolveLocalizedText(LOW_RISK_UI_LABELS.lblMonitor, lang)}:
                      </strong>
                      <ul style={{ margin: '4px 0 0', paddingLeft: 18, color: 'var(--text-secondary)' }}>
                        {item.whatToMonitor.map((mon, idx) => (
                          <li key={idx}>{resolveLocalizedText(mon, lang)}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <strong style={{ color: 'var(--text-heading)' }}>
                        {resolveLocalizedText(LOW_RISK_UI_LABELS.lblSeekHelp, lang)}:
                      </strong>
                      <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
                        {resolveLocalizedText(item.whenToSeekHelp, lang)}
                      </div>
                    </div>

                    <div
                      style={{
                        padding: '8px 10px',
                        borderRadius: 'var(--radius-control)',
                        border: '1px solid var(--danger-border)',
                        background: 'var(--danger-bg)',
                        color: 'var(--danger-text)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
                        <AlertTriangle size={14} aria-hidden="true" />
                        <span>{resolveLocalizedText(LOW_RISK_UI_LABELS.lblDangerSigns, lang)}</span>
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18 }}>
                        {item.dangerSigns.map((ds, idx) => (
                          <li key={idx}>{resolveLocalizedText(ds, lang)}</li>
                        ))}
                      </ul>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: 11.5 }}>
                      <BookOpen size={13} aria-hidden="true" />
                      <span>
                        <strong>{resolveLocalizedText(LOW_RISK_UI_LABELS.lblCitation, lang)}:</strong>{' '}
                        {item.protocolSource} ({item.citedSectionIds.join(', ')})
                      </span>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
};
