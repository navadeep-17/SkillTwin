import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { getPublicEnv, getServerEnv } from "../lib/config/env.ts";

const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

afterEach(() => {
  if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
  if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
});

test("missing Supabase configuration fails closed for public and server clients", () => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  assert.throws(() => getPublicEnv());
  assert.throws(() => getServerEnv());
});

test("partial or empty Supabase configuration fails closed", () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.invalid";
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  assert.throws(() => getPublicEnv());
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
  assert.throws(() => getPublicEnv());
});

test("explicit configuration is preserved", () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-publishable-placeholder";
  assert.equal(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL, "https://example.invalid");
  assert.equal(getServerEnv().NEXT_PUBLIC_SUPABASE_ANON_KEY, "test-publishable-placeholder");
});
