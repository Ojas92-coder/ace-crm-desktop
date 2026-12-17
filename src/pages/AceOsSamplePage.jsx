import React from 'react';
import { Sparkles, Layers } from 'lucide-react';

export default function AceOsSamplePage({ title, section, description, routePath, highlights = [] }) {
  return (
    <div style={{ padding: '24px 28px', maxWidth: 960 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 20,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: '#6366f1',
              marginBottom: 6,
            }}
          >
            {section}
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>{title}</h1>
        </div>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 12px',
            borderRadius: 999,
            fontSize: 12,
            fontWeight: 600,
            background: 'rgba(99, 102, 241, 0.12)',
            color: '#6366f1',
          }}
        >
          <Sparkles size={14} />
          Sample Page · Ready for Feature Build
        </span>
      </div>

      <div
        style={{
          background: 'var(--bg-card, #ffffff)',
          border: '1px solid var(--border-color, #e5e7eb)',
          borderRadius: 14,
          padding: 24,
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <Layers size={18} color="#6366f1" />
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Module Overview</h2>
        </div>

        <p style={{ fontSize: 14, lineHeight: 1.6, opacity: 0.85, marginBottom: 20 }}>
          {description}
        </p>

        {highlights.length > 0 && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 12,
              marginBottom: 20,
            }}
          >
            {highlights.map((item) => (
              <div
                key={item}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: '1px solid var(--border-color, #e5e7eb)',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                • {item}
              </div>
            ))}
          </div>
        )}

        <div style={{ fontSize: 12, opacity: 0.6 }}>
          Route: <code>{routePath}</code> — Feature implementation will be added here next.
        </div>
      </div>
    </div>
  );
}
