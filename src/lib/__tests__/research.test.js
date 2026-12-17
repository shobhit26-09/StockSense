import { describe, expect, it } from 'vitest';
import { emptyResearch, exportResearch, quoteState, readResearch, writeResearch, quoteDeadline, scheduledSession, inLiveSession } from '../research.js';
const now = Date.UTC(2026, 10, 19, 6, 0);
const quote = { price: 125, changePercent: 1.25, source: 'Yahoo Finance', timestamp: now };
describe('source-aware research, never trade execution', () => {
 it('does not invent a quote when the provider is unavailable', () => { for (const value of [null, {}, {price:NaN}, {price:0}, {price:-5}]) expect(quoteState(value, now).display).toBe(false); });
 it.each(['fallback', 'Demo quote', 'simulated', 'backup', 'Estimated'])('hides illustrative numbers from %s', source => { expect(quoteState({...quote,source},now).display).toBe(false); });
 it('never supplies Yahoo as an inferred source', () => { expect(quoteState({...quote,source:''},now).display).toBe(false);expect(quoteState({...quote,source:'unknown'},now).label).toBe('Source not identified'); });
 it('labels receipt time without saying live or exchange verified', () => { const state=quoteState(quote,now);expect(state.display).toBe(true);expect(state.receivedAt).toBe(now);expect(state.label).toMatch(/may be delayed/);expect(state.label).not.toMatch(/live/i); });
 it('distinguishes older, undated and invalid-future receipts', () => { expect(quoteState({...quote,timestamp:now-16*60000},now).kind).toBe('older');expect(quoteState({...quote,timestamp:undefined},now).kind).toBe('undated');expect(quoteState({...quote,timestamp:now+120000},now).receivedAt).toBe(null); });
 it('safely loads only versioned bounded research notes', () => { const data={version:1,notes:{'TCS.NS':{...emptyResearch(),thesis:'Review filings'}}};expect(readResearch({getItem:()=>JSON.stringify(data)}).notes['TCS.NS'].thesis).toBe('Review filings');for (const raw of ['{bad','{}',JSON.stringify({version:1,notes:{'TCS.NS':{...emptyResearch(),thesis:'x'.repeat(1501)}}})]) expect(readResearch({getItem:()=>raw}).error).toMatch(/not been overwritten/); });
 it('keeps read/write failure visible', () => { expect(readResearch({getItem:()=>{throw new Error()}}).error).toMatch(/could not be loaded/);expect(writeResearch({setItem:()=>{throw new Error()}},{})).toMatch(/Download/); });
 it('export preserves the watchlist, notes and source caveats without fallback figures', () => { const result=JSON.parse(exportResearch(['TCS.NS','INFY.NS'],{'TCS.NS':{...emptyResearch(),next:'Read the next filing'}},new Map([['TCS.NS',quote],['INFY.NS',{...quote,source:'backup'}]]),now));expect(result.stocks[0].research.next).toBe('Read the next filing');expect(result.stocks[0].quote.price).toBe(125);expect(result.stocks[1].quote).toBe(null);expect(result.notice).toMatch(/not investment advice/);expect(result.notice).toMatch(/not exchange trade time/); });
 it('a stalled provider cannot leave the quote UI loading forever', async () => { expect(await quoteDeadline(new Promise(()=>{}),'unavailable',5)).toBe('unavailable');expect(await quoteDeadline(Promise.resolve('quote'),'unavailable',10)).toBe('quote'); });
 it('reads the live session from the IST clock, not the viewer clock', () => {
   expect(inLiveSession(new Date('2026-11-19T04:00:00Z'))).toBe(true);  // Thursday 09:30 IST
   expect(inLiveSession(new Date('2026-11-19T03:40:00Z'))).toBe(false); // Thursday 09:10 IST
   expect(inLiveSession(new Date('2026-11-19T10:00:00Z'))).toBe(false); // Thursday 15:30 IST
   expect(inLiveSession(new Date('2026-11-21T04:00:00Z'))).toBe(false); // Saturday 09:30 IST
 });
 it('session clock uses IST, not the viewer timezone, and never claims holiday-aware live status', () => { expect(scheduledSession(new Date('2026-11-19T04:00:00Z')).label).toBe('Scheduled session · IST');expect(scheduledSession(new Date('2026-11-21T04:00:00Z')).label).toBe('Weekend · IST');expect(scheduledSession(new Date('2026-11-19T12:00:00Z')).tone).toBe('muted'); });
});
