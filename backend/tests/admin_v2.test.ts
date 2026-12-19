import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../../src/services/seed';
import { ALL_PERMISSION_KEYS, PERMISSIONS, userHasPermission } from '../../src/config/permissions';
import { evaluateSeoScore } from '../../src/utils/seoScore';

test('seed database contains 20+ merchants across plans and all Admin v2 modules', () => {
  const db = createSeedDatabase();
  const merchants = db.users.filter((u) => u.role === 'user');
  assert.ok(merchants.length >= 20, `Expected >= 20 merchants, got ${merchants.length}`);

  const plansUsed = new Set(merchants.map((m) => m.planId));
  assert.ok(plansUsed.has('plan_trial'));
  assert.ok(plansUsed.has('plan_pro'));
  assert.ok(plansUsed.has('plan_business'));

  assert.ok(db.planOrders.length > 0, 'Expected seeded plan orders');
  assert.ok(db.coupons.length > 0, 'Expected seeded coupons');
  assert.ok(db.seoPages.length > 0, 'Expected seeded SEO pages');
  assert.ok(db.blogs.length > 0, 'Expected seeded blog posts');
  assert.ok(db.tickets.length > 0, 'Expected seeded support tickets');
  assert.ok(db.emailTemplates.length >= 9, 'Expected 9 system email templates');
  assert.ok(db.fraudFlags.length > 0, 'Expected seeded fraud flags');
  assert.ok(db.blocklist.length > 0, 'Expected seeded blocklist rules');
  assert.ok(db.affiliates.length > 0, 'Expected seeded affiliates');
  assert.ok(db.payoutRequests.length > 0, 'Expected seeded payout requests');
});

test('RBAC permissions are unique and strictly enforced for staff vs super_admin', () => {
  const uniqueKeys = new Set(ALL_PERMISSION_KEYS);
  assert.equal(uniqueKeys.size, PERMISSIONS.length, 'Permission keys must be unique');

  const db = createSeedDatabase();
  const superAdmin = db.users.find((u) => u.role === 'super_admin');
  const support = db.users.find((u) => u.email === 'support@demo.com');
  const merchant = db.users.find((u) => u.email === 'merchant@demo.com');

  assert.ok(superAdmin && support && merchant);
  assert.equal(userHasPermission(superAdmin, 'backups.manage'), true);
  assert.equal(userHasPermission(support, 'tickets.manage'), true);
  assert.equal(userHasPermission(support, 'backups.manage'), false);
  assert.equal(userHasPermission(merchant, 'dashboard.view'), false);
});

test('SEO scorer returns high score for complete optimized metadata and low score for empty metadata', () => {
  const empty = evaluateSeoScore({
    title: '',
    description: '',
    focusKeyword: 'bkash gateway',
    slug: 'post',
    wordCount: 20,
    hasSingleH1: false,
    imagesMissingAlt: 2,
  });
  assert.ok(empty.score < 40, `Expected low SEO score, got ${empty.score}`);

  const good = evaluateSeoScore({
    title: 'bKash Payment Gateway Automation Guide for Bangladesh',
    description:
      'Learn how to automate bKash payment gateway verification in Bangladesh with instant SMS parsing, secure HMAC webhooks, and zero transaction fees.',
    focusKeyword: 'bkash payment gateway',
    slug: 'bkash-payment-gateway-automation-guide',
    wordCount: 650,
    hasSingleH1: true,
    ogImage: '/assets/methods/bkash.svg',
    canonical: 'https://paynest.bd/blog/bkash-payment-gateway-automation-guide',
    imagesMissingAlt: 0,
  });
  assert.ok(good.score >= 70, `Expected high SEO score >= 70, got ${good.score}`);
});
