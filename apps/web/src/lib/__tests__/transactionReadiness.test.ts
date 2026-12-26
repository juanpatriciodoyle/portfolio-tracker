import { describe, expect, it } from 'vitest';
import { missingFields, type TransactionFields } from '../transactionReadiness';

const buy: TransactionFields = { type: 'BOUGHT', symbol: 'AAPL', quantity: '1', amount: '1800', fee: '0', date: '2026-01-05', region: 'North America', selling: null };
const sale: TransactionFields = { ...buy, type: 'SOLD', selling: { quantity: 10 } };
const deposit: TransactionFields = { ...buy, type: 'DEPOSIT', symbol: '', quantity: '1', region: '' };

describe('missingFields: what a transaction still needs before it can be saved', () => {
  it.each([
    ['a purchase', buy],
    ['a sale', sale],
    ['a deposit', deposit],
    ['a withdrawal', { ...deposit, type: 'WITHDRAWAL' as const }],
  ])('nothing, once %s has everything', (_, fields) => {
    expect(missingFields(fields)).toEqual([]);
  });

  it('names everything an untouched purchase needs, in the order the form asks for it', () => {
    expect(missingFields({ ...buy, symbol: ' ', quantity: '', amount: '', date: '', region: '' })).toEqual(['instrument', 'quantity', 'amount', 'date', 'region']);
  });

  it('asks what is being sold, and for no more of it than is held', () => {
    expect(missingFields({ ...sale, selling: null, quantity: '', amount: '' })).toEqual(['holding', 'quantity', 'amount']);
    expect(missingFields({ ...sale, quantity: '11' })).toEqual(['wrongQuantity']);
    expect(missingFields({ ...sale, quantity: '10' })).toEqual([]);
  });

  it('asks a cash movement only for its amount and its day', () => {
    expect(missingFields({ ...deposit, amount: '', date: '' })).toEqual(['amount', 'date']);
  });

  it.each(['0', '-1', 'abc'])('takes no quantity of "%s"', (quantity) => {
    expect(missingFields({ ...buy, quantity })).toEqual(['wrongQuantity']);
  });

  it('tells an empty quantity from one that will not do', () => {
    expect(missingFields({ ...buy, quantity: ' ' })).toEqual(['quantity']);
  });

  it('lets a purchase or a sale be for nothing, but not a cash movement or a correction', () => {
    expect(missingFields({ ...buy, amount: '0' })).toEqual([]);
    expect(missingFields({ ...sale, amount: '0' })).toEqual([]);
    expect(missingFields({ ...deposit, amount: '0' })).toEqual(['amount']);
    expect(missingFields({ ...buy, amount: '0', correcting: true })).toEqual(['amount']);
  });

  it('takes no amount below zero', () => {
    for (const fields of [buy, sale, deposit]) expect(missingFields({ ...fields, amount: '-5' })).toEqual(['amount']);
  });

  it('reads an empty fee as none, and refuses one below zero', () => {
    expect(missingFields({ ...buy, fee: '' })).toEqual([]);
    expect(missingFields({ ...buy, fee: '-1' })).toEqual(['fee']);
  });

  it('never asks a correction what was traded, only for its figures', () => {
    expect(missingFields({ ...buy, symbol: '', region: '', correcting: true })).toEqual([]);
    expect(missingFields({ ...sale, selling: null, quantity: '', correcting: true })).toEqual(['quantity']);
  });
});
