export const money = (value: number): string => {
  const sign = value < 0 ? '−' : '';
  return `${sign}$${Math.abs(Math.round(value)).toLocaleString('en-US')}`;
};

export const pct = (value: number, decimals = 1): string => `${(value * 100).toFixed(decimals)}%`;

export const num = (value: number, decimals = 0): string =>
  value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
