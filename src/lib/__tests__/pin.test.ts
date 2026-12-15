import { describe, expect, it } from '@jest/globals';

import { isPinFormat, isWeakPin, newPinProblem, pinResultMessage } from '../pin';

describe('pin rules', () => {
  it('format: 4 to 6 digits', () => {
    expect(isPinFormat('2580')).toBe(true);
    expect(isPinFormat('258013')).toBe(true);
    expect(isPinFormat('258')).toBe(false);
    expect(isPinFormat('2580134')).toBe(false);
    expect(isPinFormat('25a0')).toBe(false);
  });
  it('weak: repeats and runs', () => {
    for (const p of ['0000', '1111', '999999', '1234', '3456', '123456', '7890', '4321', '987654', '0987'])
      expect(isWeakPin(p)).toBe(true);
    for (const p of ['2580', '1357', '846201', '1243']) expect(isWeakPin(p)).toBe(false);
  });
  it('new pin problems', () => {
    expect(newPinProblem('25', '')).toMatch(/4 to 6/);
    expect(newPinProblem('1234', '1234')).toMatch(/easy/);
    expect(newPinProblem('2580', '2581')).toMatch(/match/);
    expect(newPinProblem('2580', '25')).toBeNull();
    expect(newPinProblem('2580', '2580')).toBeNull();
  });
  it('messages', () => {
    expect(pinResultMessage({ status: 'ok' })).toBeNull();
    expect(pinResultMessage({ status: 'wrong', attemptsLeft: 1 })).toMatch(/1 try left/);
    expect(pinResultMessage({ status: 'locked', retryAfterSeconds: 900 })).toMatch(/15 minutes/);
    expect(pinResultMessage({ status: 'reset' })).toMatch(/cleared/);
  });
});
