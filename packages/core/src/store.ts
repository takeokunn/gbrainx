import type { Store } from './index';

export const STORE_KEY = 'gbrainx:v1';
export const STORE_MAX_BYTES = 4 * 1024 * 1024;

type ObjectValue = Record<string, unknown>;
const object = (value: unknown): value is ObjectValue => value !== null && typeof value === 'object' && !Array.isArray(value);
const string = (value: unknown): value is string => typeof value === 'string';
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(string);
const oneOf = (value: unknown, choices: readonly string[]): boolean => string(value) && choices.includes(value);
const money = (value: unknown): boolean => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return false;
  const cents = value * 100;
  return Number.isSafeInteger(Math.round(cents)) && Math.round(cents) / 100 === value;
};
const unique = (items: ObjectValue[]): boolean => new Set(items.map((item) => item.id)).size === items.length;

function validPage(value: unknown): value is ObjectValue {
  return object(value) && string(value.id) && string(value.title) && string(value.markdown) && strings(value.links)
    && oneOf(value.class, ['expertise', 'personal', 'customer', 'secret', 'purchased']) && typeof value.keep === 'boolean';
}
function validPack(value: unknown): value is ObjectValue {
  return object(value) && string(value.id) && string(value.title) && string(value.version) && string(value.domain)
    && strings(value.errorSignatures) && strings(value.nodes) && string(value.markdown)
    && string(value.summary) && value.summary.length <= 2000
    && Array.isArray(value.pages) && value.pages.every((page: unknown) => object(page) && string(page.id) && string(page.markdown))
    && Array.isArray(value.scrubbed) && value.scrubbed.every((entry: unknown) => object(entry) && string(entry.kind)
      && typeof entry.count === 'number' && Number.isSafeInteger(entry.count) && entry.count >= 0)
    && object(value.eval) && string(value.eval.without) && string(value.eval.with) && value.eval.recorded === true
    && money(value.priceUsd) && oneOf(value.author, ['you', 'seed']) && string(value.createdAt);
}
function validTx(value: unknown): value is ObjectValue {
  return object(value) && string(value.id) && string(value.packId) && string(value.sessionId) && string(value.at)
    && money(value.amountUsd) && money(value.authorUsd) && money(value.feeUsd)
    && oneOf(value.via, ['web', 'mcp']) && oneOf(value.result, ['running', 'solved', 'unsolved']) && strings(value.pagesUsed);
}
function validSession(value: unknown): value is ObjectValue {
  return object(value) && string(value.id) && string(value.startedAt) && money(value.spentUsd)
    && Array.isArray(value.calls) && value.calls.every((call: unknown) => object(call)
      && oneOf(call.tool, ['search', 'buy', 'load']) && string(call.at) && string(call.summary)
      && (call.tool === 'buy' ? string(call.txId) : call.txId === undefined || string(call.txId)));
}

export function validateStore(value: unknown): value is Store {
  if (!object(value) || value.version !== 1 || typeof value.rev !== 'number' || !Number.isSafeInteger(value.rev) || value.rev < 0
    || !object(value.brain) || !Array.isArray(value.brain.pages) || !value.brain.pages.every(validPage)
    || !Array.isArray(value.packs) || !value.packs.every(validPack) || !unique(value.packs)
    || !object(value.wallet) || !money(value.wallet.buyerUsd) || !money(value.wallet.perPurchaseCapUsd) || !money(value.wallet.sessionCapUsd)
    || !Array.isArray(value.ledger) || !value.ledger.every(validTx) || !unique(value.ledger)
    || !Array.isArray(value.sessions) || !value.sessions.every(validSession) || !unique(value.sessions)) return false;
  return true;
}

function utf8Length(text: string): number {
  let length = 0;
  for (const char of text) {
    const point = char.codePointAt(0)!;
    length += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    if (length > STORE_MAX_BYTES) return length;
  }
  return length;
}

export function parseStore(json: string): Store {
  if (typeof json !== 'string' || utf8Length(json) > STORE_MAX_BYTES) throw new Error('Invalid store size');
  const value: unknown = JSON.parse(json);
  if (!validateStore(value)) throw new Error('Invalid store');
  return value;
}

export function serializeStore(store: Store): string {
  if (!validateStore(store)) throw new Error('Invalid store');
  const json = JSON.stringify(store);
  if (utf8Length(json) > STORE_MAX_BYTES) throw new Error('Invalid store size');
  return json;
}
