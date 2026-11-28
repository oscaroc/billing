import assert from "node:assert/strict";
import test from "node:test";
import { validateInvoice, isOverdue } from "../lib/billing.ts";

const valid={customer:"Acme, Inc.",billingEmail:"billing@acme.test",billingAddress:"1 Main St",issueDate:"2026-08-24",dueDate:"2026-09-23",currency:"cad",discount:50,taxRate:5,lines:[{description:"Nivora monthly",quantity:2,rate:100}]};

test("calculates authoritative invoice totals",()=>{
  const invoice=validateInvoice(valid);
  assert.equal(invoice.subtotal,200);
  assert.equal(invoice.tax,7.5);
  assert.equal(invoice.total,157.5);
  assert.equal(invoice.currency,"CAD");
});

test("rejects client totals and invalid financial inputs",()=>{
  assert.equal(validateInvoice({...valid,total:1}).total,157.5);
  assert.throws(()=>validateInvoice({...valid,discount:201}),/Discount cannot exceed/);
  assert.throws(()=>validateInvoice({...valid,taxRate:101}),/tax rate is invalid/);
  assert.throws(()=>validateInvoice({...valid,lines:[{description:"",quantity:1,rate:10}]}),/line items are invalid/);
});

test("rejects invalid invoice identity and dates",()=>{
  assert.throws(()=>validateInvoice({...valid,billingEmail:"invalid"}),/required/);
  assert.throws(()=>validateInvoice({...valid,dueDate:"2026-08-23"}),/cannot precede/);
  assert.throws(()=>validateInvoice({...valid,currency:"US"}),/Currency is invalid/);
});

test("stamps a billing month, defaulting to the issue month",()=>{
  assert.equal(validateInvoice(valid).billingPeriod,"2026-08");
  assert.equal(validateInvoice({...valid,billingPeriod:"2026-07"}).billingPeriod,"2026-07");
  assert.throws(()=>validateInvoice({...valid,billingPeriod:"2026-13"}),/Billing month is invalid/);
  assert.throws(()=>validateInvoice({...valid,billingPeriod:"July"}),/Billing month is invalid/);
});

test("derives overdue from due date and balance, not stored status",()=>{
  const today="2026-11-28";
  assert.equal(isOverdue("Sent",500,"2026-10-16T00:00:00.000Z",today),true);
  assert.equal(isOverdue("Partially Paid",10,"2026-11-27",today),true);
  assert.equal(isOverdue("Sent",500,"2026-11-28",today),false);
  assert.equal(isOverdue("Sent",0,"2026-10-16",today),false);
  for(const status of ["Draft","Paid","Voided"]) assert.equal(isOverdue(status,500,"2026-10-16",today),false);
});
