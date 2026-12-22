// Theme tokens come from config.json; this module adds derived values only.
export function buildThemes(cfg) {
  const make = (name) => {
    const c = cfg.colors[name];
    return {
      name,
      ...c,
      // 4-step contribution ramp picked from the 7-shade ramp
      contrib: [c.ramp[1], c.ramp[3], c.ramp[4], c.ramp[name === 'dark' ? 5 : 5]],
      langs: cfg.colors.languages[name],
      isDark: name === 'dark'
    };
  };
  return { light: make('light'), dark: make('dark') };
}
