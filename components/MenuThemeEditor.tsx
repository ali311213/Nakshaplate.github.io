
'use client';

import { useState } from 'react';
import { saveMenuTheme } from '@/app/actions';

const themes = {
  classic: {
    background: '#faf6ef',
    primary: '#9a3412',
    card: '#ffffff',
  },
  dark: {
    background: '#171717',
    primary: '#d4a64a',
    card: '#262626',
  },
  green: {
    background: '#f1f7ef',
    primary: '#26734d',
    card: '#ffffff',
  },
  ocean: {
    background: '#edf5fa',
    primary: '#176b87',
    card: '#ffffff',
  },
  pink: {
    background: '#fff1f4',
    primary: '#be426a',
    card: '#ffffff',
  },
};

type ThemeName = keyof typeof themes;

type Theme = {
  preset: ThemeName;
  background: string;
  primary: string;
  card: string;
};

export default function MenuThemeEditor({
  restaurantId,
  initialTheme,
}: {
  restaurantId: string;
  initialTheme?: Partial<Theme> | null;
}) {
  const [theme, setTheme] = useState<Theme>({
    ...themes.classic,
    preset: 'classic',
    ...initialTheme,
  });

  function chooseTheme(name: ThemeName) {
    setTheme({ ...themes[name], preset: name });
  }

  function changeColor(key: 'background' | 'primary' | 'card', value: string) {
    setTheme((old) => ({ ...old, [key]: value, preset: 'classic' }));
  }

  return (
    <section className="card stack">
      <h2 style={{ marginTop: 0 }}>Menu Appearance</h2>
      <p className="muted">
        Choose a design and customize your restaurant menu.
      </p>

      <label>
        Choose a theme
        <select
          value={theme.preset}
          onChange={(e) => chooseTheme(e.target.value as ThemeName)}
        >
          <option value="classic">Classic</option>
          <option value="dark">Luxury Dark</option>
          <option value="green">Fresh Green</option>
          <option value="ocean">Ocean Blue</option>
          <option value="pink">Soft Pink</option>
        </select>
      </label>

      <strong>Customize colours</strong>

      {([
        ['background', 'Background colour'],
        ['primary', 'Button and accent colour'],
        ['card', 'Menu card colour'],
      ] as const).map(([key, label]) => (
        <label key={key} className="row">
          <input
            type="color"
            value={theme[key]}
            onChange={(e) => changeColor(key, e.target.value)}
            style={{ width: 55, height: 42, padding: 3 }}
          />
          <span>{label}</span>
          <span className="muted">{theme[key]}</span>
        </label>
      ))}

      <strong>Live preview</strong>

      <div
        style={{
          background: theme.background,
          color: theme.primary,
          padding: 18,
          borderRadius: 14,
          border: '1px solid #ddd',
        }}
      >
        <div
          style={{
            background: theme.card,
            padding: 15,
            borderRadius: 12,
            color: theme.primary,
          }}
        >
          <h3>My Restaurant</h3>
          <p>Welcome to our menu!</p>
          <button
            type="button"
            style={{
              background: theme.primary,
              borderColor: theme.primary,
            }}
          >
            View Menu
          </button>
        </div>
      </div>

      <form action={saveMenuTheme} className="stack">
        <input type="hidden" name="id" value={restaurantId} />
        <input
          type="hidden"
          name="back"
          value={`/dashboard/${restaurantId}`}
        />
        <input type="hidden" name="preset" value={theme.preset} />
        <input type="hidden" name="background" value={theme.background} />
        <input type="hidden" name="primary" value={theme.primary} />
        <input type="hidden" name="card" value={theme.card} />

        <button type="submit">Save Menu Theme</button>
      </form>

      <button
        type="button"
        className="ghost"
        onClick={() => chooseTheme('classic')}
      >
        Reset to Default
      </button>
    </section>
  );
}
