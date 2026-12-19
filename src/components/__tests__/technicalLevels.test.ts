import { describe, expect, it } from 'vitest';
import { splitLevels } from '../TechnicalAnalysis';

describe('key trading levels', () => {
  it('puts a level above the price in resistance and one below it in support', () => {
    const { resistance, support } = splitLevels(
      [
        { label: '52W high', value: 1611.8 },
        { label: 'SMA 50', value: 1279.95 },
        { label: 'SMA 20', value: 1324.96 },
        { label: '52W low', value: 1152.2 },
      ],
      1246,
    );
    expect(resistance.map((l) => l.label)).toEqual(['SMA 50', 'SMA 20']);
    expect(support.map((l) => l.label)).toEqual(['52W low']);
  });

  it('never lists a level above the price as support', () => {
    const { support } = splitLevels(
      [{ label: 'SMA 20', value: 1324.96 }, { label: 'SMA 50', value: 1279.95 }],
      1246,
    );
    expect(support).toEqual([]);
  });

  it('orders each side nearest to the price first', () => {
    const { resistance, support } = splitLevels(
      [{ label: 'a', value: 1300 }, { label: 'b', value: 1260 }, { label: 'c', value: 1200 }, { label: 'd', value: 1240 }],
      1250,
    );
    expect(resistance.map((l) => l.value)).toEqual([1260, 1300]);
    expect(support.map((l) => l.value)).toEqual([1240, 1200]);
  });

  it('drops missing and non-finite levels', () => {
    const { resistance, support } = splitLevels(
      [{ label: 'x', value: null }, { label: 'y', value: Number.NaN }, { label: 'z', value: 1300 }],
      1250,
    );
    expect(resistance.map((l) => l.label)).toEqual(['z']);
    expect(support).toEqual([]);
  });

  it('returns nothing when the price is unknown', () => {
    expect(splitLevels([{ label: 'z', value: 1300 }], 0)).toEqual({ resistance: [], support: [] });
  });
});
