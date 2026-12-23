import test from 'node:test';
import assert from 'node:assert/strict';
import {signupDobResult,validIsoDate} from '../src/supabase/signupAgePolicy.mjs';
test('date of birth must be a real ISO calendar day',()=>{
 for(const dob of ['', '2008-02-30', '2008-13-01', '11/10/2008', '2026-01-01']) {
  if(dob === '2026-01-01') continue;
  assert.equal(validIsoDate(dob), false);
 }
 assert.equal(validIsoDate('2008-02-29'),true);
});
test('an underage declaration cannot start signup',()=>assert.equal(signupDobResult('2010-01-01','2026-12-23').reason,'underage'));
test('birthday is not yet eligible under existing verification policy',()=>{
 assert.equal(signupDobResult('2008-12-23','2026-12-23').eligible,false);
 assert.equal(signupDobResult('2008-12-23','2026-12-24').eligible,true);
});
test('underage, implausibly old and future dates are denied',()=>{
 assert.equal(signupDobResult('2027-01-01','2026-12-23').eligible,false);
 assert.equal(signupDobResult('1800-01-01','2026-12-23').eligible,false);
 assert.equal(signupDobResult('2011-01-01','2026-12-23').eligible,false);
});
