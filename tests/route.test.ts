import { describe, expect, it } from 'vitest';
import { fromOsrm, type OsrmAnswer } from '../src/data/OsrmRoutes.ts';
import { progress, shouldReroute } from '../src/domain/route.ts';

const step = (type: string, modifier: string, name: string, coordinates: [number, number][]) => ({ name, maneuver: { type, modifier }, geometry: { coordinates } });
// Norrut cirka 222 m, sedan höger cirka 113 m.
const answer: OsrmAnswer = { code: 'Ok', routes: [{ duration: 240, legs: [{ steps: [
  step('depart', 'right', 'Agatan', [[18, 59.3], [18, 59.301]]),
  step('new name', 'straight', 'Bgatan', [[18, 59.301], [18, 59.302]]),
  step('turn', 'right', 'Cgatan', [[18, 59.302], [18.002, 59.302]]),
  step('arrive', 'left', '', [[18.002, 59.302], [18.002, 59.302]]),
] }] }] };
const route = fromOsrm(answer);
const goal = { lat: 59.302, lng: 18.002 };

describe('vägvisning', () => {
  it('översätter svaret och hoppar över gator som bara byter namn', () => {
    expect(route.steps.map((s) => s.text)).toEqual(['Sväng höger, Cgatan']);
    expect(route.lengthM).toBeCloseTo(336, -1);
    expect(() => fromOsrm({ code: 'NoRoute' })).toThrow();
  });
  it('räknar ner till nästa sväng och målet', () => {
    const p = progress(route, { lat: 59.301, lng: 18 }, goal);
    expect(p.nextInM).toBeCloseTo(111, -1);
    expect(p.remainingM).toBeCloseTo(225, -1);
    expect(p.offM).toBeLessThan(1);
    expect(p.arrived).toBe(false);
    expect(progress(route, { lat: 59.302, lng: 18.001 }, goal).next).toBeNull();
  });
  it('framme vid målet, eller där vägen tar slut', () => {
    expect(progress(route, goal, goal).arrived).toBe(true);
    expect(progress(route, goal, { lat: 59.3026, lng: 18.002 })).toMatchObject({ arrived: true });
  });
  it('ny väg bara när man gått fel på riktigt', () => {
    expect(progress(route, { lat: 59.301, lng: 18.002 }, goal).offM).toBeGreaterThan(100);
    expect(shouldReroute(100, 10, 50, 20_000)).toBe(true);
    expect(shouldReroute(45, 30, 50, 20_000)).toBe(false); // osäker GPS
    expect(shouldReroute(100, 10, 5, 20_000)).toBe(false); // står still
    expect(shouldReroute(100, 10, 50, 5_000)).toBe(false); // nyss frågat
  });
});
