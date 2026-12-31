import assert from 'node:assert/strict';
import { createAuthClient, AuthApiError, isAuthApiError } from '@neondatabase/auth';
import { BetterAuthReactAdapter } from '@neondatabase/auth/react/adapters';

console.log('====================================================');
console.log(' CHALLENGER AUTH STRESS & ADVERSARIAL HARNESS');
console.log(' Target: AuthContext logic & @neondatabase/auth integration');
console.log('====================================================\n');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

async function runTest(name, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`[PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`[FAIL] ${name}: ${err.message}`);
    if (err.stack) console.error(err.stack.split('\n').slice(1, 4).join('\n'));
    failedTests++;
  }
}

// ============================================================================
// SIMULATED ENVIRONMENT & UTILITIES (Matching AuthContext.jsx)
// ============================================================================

class MockLocalStorage {
  constructor() {
    this.store = {};
  }
  getItem(key) {
    return this.store[key] ?? null;
  }
  setItem(key, value) {
    this.store[key] = String(value);
  }
  removeItem(key) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
  }
}

const mockLocalStorage = new MockLocalStorage();

// Exact replica of formatUser from AuthContext.jsx lines 22-41
const formatUser = (neonUser, token) => {
  if (!neonUser) return null;
  const displayName =
    neonUser.name ||
    (neonUser.username ? neonUser.username.split('@')[0] : null) ||
    (neonUser.email ? neonUser.email.split('@')[0] : 'User');
  const avatarUrl =
    neonUser.avatar ||
    neonUser.image ||
    `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(displayName)}`;
  return {
    ...neonUser,
    id: neonUser.id,
    email: neonUser.email,
    username: neonUser.username || neonUser.email,
    name: displayName,
    avatar: avatarUrl,
    token: token || neonUser.token || '',
  };
};

// Harness creating an isolated AuthContext instance with mockable authClient
function createAuthContextInstance(customAuthClient) {
  let user = null;
  let isLoggedIn = false;
  let lastToast = null;

  // Hydration logic matching AuthContext.jsx lines 45-58
  const saved = mockLocalStorage.getItem('whiteflow_user');
  if (saved) {
    try {
      user = JSON.parse(saved);
      isLoggedIn = true;
    } catch {
      user = null;
      isLoggedIn = false;
    }
  }

  const showToast = (msg) => {
    lastToast = msg;
  };

  const signup = async (username, email, password, _turnstileToken) => {
    try {
      const res = await customAuthClient.signUp.email({
        email,
        password,
        name: username,
      });

      if (res?.error) {
        showToast(res.error.message || 'Signup failed');
        return false;
      }

      const createdUser = res?.data?.user || res?.user;
      const sessionToken = res?.data?.token || res?.token || res?.data?.session?.token || '';

      if (createdUser) {
        const mappedUser = formatUser(createdUser, sessionToken);
        user = mappedUser;
        isLoggedIn = true;
        try {
          mockLocalStorage.setItem('whiteflow_user', JSON.stringify(mappedUser));
        } catch (err) {
          console.warn('Could not save user to localStorage:', err);
        }
        showToast(`Welcome, ${mappedUser.name}!`);
      } else {
        showToast(`Welcome, ${username}!`);
      }

      return true;
    } catch (error) {
      if (isAuthApiError(error) || error instanceof AuthApiError) {
        showToast(error.message || 'Signup failed');
      } else {
        showToast(error?.message || 'Error connecting to authentication service.');
      }
      return false;
    }
  };

  const login = async (usernameOrEmail, password, _turnstileToken) => {
    try {
      const res = await customAuthClient.signIn.email({
        email: usernameOrEmail,
        password,
      });

      if (res?.error) {
        showToast(res.error.message || 'Login failed');
        return false;
      }

      const signedInUser = res?.data?.user || res?.user;
      const sessionToken = res?.data?.token || res?.token || res?.data?.session?.token || '';

      if (signedInUser) {
        const mappedUser = formatUser(signedInUser, sessionToken);
        user = mappedUser;
        isLoggedIn = true;
        try {
          mockLocalStorage.setItem('whiteflow_user', JSON.stringify(mappedUser));
        } catch (err) {
          console.warn('Could not save to localStorage:', err);
        }
        showToast(`Welcome back, ${mappedUser.name}!`);
      } else {
        showToast('Welcome back!');
      }

      return true;
    } catch (error) {
      if (isAuthApiError(error) || error instanceof AuthApiError) {
        showToast(error.message || 'Invalid credentials');
      } else {
        showToast(error?.message || 'Error connecting to authentication service.');
      }
      return false;
    }
  };

  const logout = async () => {
    try {
      if (customAuthClient.signOut) {
        await customAuthClient.signOut();
      }
    } catch (error) {
      console.warn('Error signing out:', error);
    } finally {
      isLoggedIn = false;
      user = null;
      mockLocalStorage.removeItem('whiteflow_user');
      showToast('You have successfully logged out.');
    }
  };

  return {
    getUser: () => user,
    isLoggedIn: () => isLoggedIn,
    getLastToast: () => lastToast,
    signup,
    login,
    logout,
  };
}

// ============================================================================
// SUITE 1: FORMATUSER SCHEMA & DOWNSTREAM COMPATIBILITY
// ============================================================================
console.log('--- Suite 1: formatUser Normalization & Downstream Contracts ---');

await runTest('formatUser handles null/undefined input gracefully', () => {
  assert.equal(formatUser(null), null);
  assert.equal(formatUser(undefined), null);
});

await runTest('formatUser maps full Neon user object with expected schema', () => {
  const neonUser = {
    id: 'user_123',
    email: 'alice@example.com',
    name: 'Alice Wonderland',
    createdAt: new Date().toISOString(),
  };
  const token = 'session_token_xyz';
  const mapped = formatUser(neonUser, token);

  assert.equal(mapped.id, 'user_123');
  assert.equal(mapped.email, 'alice@example.com');
  assert.equal(mapped.username, 'alice@example.com'); // backward compatibility for consumers
  assert.equal(mapped.name, 'Alice Wonderland');
  assert.equal(mapped.token, 'session_token_xyz');
  assert.ok(mapped.avatar.startsWith('https://api.dicebear.com/'));
  assert.ok(mapped.avatar.includes(encodeURIComponent('Alice Wonderland')));
});

await runTest('formatUser falls back to email prefix when name is missing', () => {
  const neonUser = {
    id: 'user_no_name',
    email: 'bob.builder@example.com',
  };
  const mapped = formatUser(neonUser);
  assert.equal(mapped.name, 'bob.builder');
  assert.equal(mapped.username, 'bob.builder@example.com');
  assert.ok(mapped.avatar.includes('bob.builder'));
});

await runTest('formatUser handles avatar with XSS / special characters safely', () => {
  const neonUser = {
    id: 'user_xss',
    email: 'evil<script>@example.com',
    name: '<script>alert("xss")</script>',
  };
  const mapped = formatUser(neonUser);
  // URL encoding must prevent raw unescaped script tag inside avatar query
  assert.ok(!mapped.avatar.includes('<script>'));
  assert.ok(mapped.avatar.includes('%3Cscript%3E'));
});

// ============================================================================
// SUITE 2: LOCALSTORAGE HYDRATION & CORRUPTION RESILIENCE
// ============================================================================
console.log('\n--- Suite 2: LocalStorage Resilience & Hydration ---');

await runTest('Hydration handles corrupted JSON in localStorage without throwing', () => {
  mockLocalStorage.setItem('whiteflow_user', '{invalid-json-data:::');
  const ctx = createAuthContextInstance({
    signUp: { email: async () => ({}) },
    signIn: { email: async () => ({}) },
  });
  assert.equal(ctx.getUser(), null);
  assert.equal(ctx.isLoggedIn(), false);
});

await runTest('Hydration loads valid existing user state synchronously', () => {
  const existingUser = {
    id: 'persisted_user_42',
    email: 'persisted@example.com',
    username: 'persisted@example.com',
    name: 'Persisted User',
    avatar: 'https://example.com/avatar.png',
    token: 'jwt-123',
  };
  mockLocalStorage.setItem('whiteflow_user', JSON.stringify(existingUser));
  const ctx = createAuthContextInstance({
    signUp: { email: async () => ({}) },
    signIn: { email: async () => ({}) },
  });
  assert.deepEqual(ctx.getUser(), existingUser);
  assert.equal(ctx.isLoggedIn(), true);
});

await runTest('Logout clears both memory state and localStorage', async () => {
  const ctx = createAuthContextInstance({
    signOut: async () => {},
  });
  await ctx.logout();
  assert.equal(ctx.getUser(), null);
  assert.equal(ctx.isLoggedIn(), false);
  assert.equal(mockLocalStorage.getItem('whiteflow_user'), null);
  assert.equal(ctx.getLastToast(), 'You have successfully logged out.');
});

// ============================================================================
// SUITE 3: ADVERSARIAL INPUTS (EMPTY, MALFORMED, SQLI, XSS, OVERSIZED)
// ============================================================================
console.log('\n--- Suite 3: Adversarial Input Vectors to signup / login ---');

const adversarialVectors = [
  { label: 'Empty credentials', username: '', email: '', password: '' },
  { label: 'Whitespace-only', username: '   ', email: '   \t  ', password: ' \n  ' },
  { label: 'Malformed email (no domain)', username: 'admin', email: 'notanemail', password: 'P@ssword123' },
  { label: 'Malformed email (no TLD)', username: 'admin', email: 'user@localhost', password: 'P@ssword123' },
  { label: 'Malformed email (leading dot)', username: 'admin', email: '.user@domain.com', password: 'P@ssword123' },
  { label: 'SQL Injection: simple OR', username: "admin' OR '1'='1", email: "admin' OR '1'='1@domain.com", password: "' OR 1=1 --" },
  { label: 'SQL Injection: DROP TABLE', username: "robert'); DROP TABLE students;--", email: "drop@table.com", password: "'; DROP TABLE users; --" },
  { label: 'SQL Injection: UNION SELECT', username: "user' UNION SELECT 1, 'admin', 'hash'--", email: "union@test.com", password: "union" },
  { label: 'XSS: script tag', username: '<script>alert("xss")</script>', email: 'xss@alert.org', password: '"><script>alert(1)</script>' },
  { label: 'XSS: image onerror', username: '<img src=x onerror=alert(1)>', email: 'img@onerror.org', password: '<svg onload=alert(1)>' },
  { label: 'Giant string (10,000 chars)', username: 'A'.repeat(10000), email: `${'B'.repeat(100)}@example.com`, password: 'C'.repeat(10000) },
  { label: 'Unicode & Emoji payload', username: '👑 WhiteFlow User 🔥', email: '🚀emoji@example.com', password: 'Пароль123!@#' },
];

for (const vec of adversarialVectors) {
  await runTest(`Adversarial vector: ${vec.label}`, async () => {
    let capturedPayload = null;
    const mockAuthClient = {
      signUp: {
        email: async (payload) => {
          capturedPayload = payload;
          // Simulate Neon rejection for invalid inputs or success for exotic strings
          if (!payload.email || !payload.email.includes('@') || payload.email.trim() === '') {
            return { error: { message: 'Invalid email address', code: 'INVALID_EMAIL' } };
          }
          if (payload.password.length < 8) {
            return { error: { message: 'Password too short', code: 'PASSWORD_TOO_SHORT' } };
          }
          return {
            data: {
              user: {
                id: 'gen_id_' + Math.random().toString(36).substring(2, 6),
                email: payload.email,
                name: payload.name,
              },
              token: 'tok_123',
            },
          };
        },
      },
      signIn: {
        email: async (payload) => {
          if (!payload.email || !payload.email.includes('@')) {
            return { error: { message: 'Invalid credentials', code: 'INVALID_CREDENTIALS' } };
          }
          return {
            data: {
              user: { id: 'usr_login_1', email: payload.email, name: 'User' },
              token: 'tok_login',
            },
          };
        },
      },
    };

    const ctx = createAuthContextInstance(mockAuthClient);

    // Call signup
    const signupResult = await ctx.signup(vec.username, vec.email, vec.password);
    assert.equal(typeof signupResult, 'boolean');
    assert.equal(capturedPayload.email, vec.email);
    assert.equal(capturedPayload.password, vec.password);
    assert.equal(capturedPayload.name, vec.username);

    // Call login
    const loginResult = await ctx.login(vec.email, vec.password);
    assert.equal(typeof loginResult, 'boolean');

    // Verify no secret leak in toast (if password non-empty)
    const toast = ctx.getLastToast() || '';
    if (vec.password && vec.password.trim().length > 3) {
      assert.ok(!toast.includes(vec.password), 'Toast leaked password string!');
    }
  });
}

// ============================================================================
// SUITE 4: ERROR HANDLING (API ERRORS, 500S, NETWORK EXCEPTIONS)
// ============================================================================
console.log('\n--- Suite 4: Network & API Error Handling ---');

mockLocalStorage.clear();

await runTest('Signup handles AuthApiError exception gracefully', async () => {
  mockLocalStorage.clear();
  const throwingClient = {
    signUp: {
      email: async () => {
        const err = new AuthApiError('User already exists in organization');
        err.status = 409;
        throw err;
      },
    },
  };
  const ctx = createAuthContextInstance(throwingClient);
  const result = await ctx.signup('alice', 'alice@exists.com', 'SecureP@ss123');
  assert.equal(result, false);
  assert.equal(ctx.getLastToast(), 'User already exists in organization');
  assert.equal(ctx.isLoggedIn(), false);
});

await runTest('Signup handles raw network fetch TypeError gracefully', async () => {
  mockLocalStorage.clear();
  const networkFailingClient = {
    signUp: {
      email: async () => {
        throw new TypeError('Failed to fetch: net::ERR_CONNECTION_REFUSED');
      },
    },
  };
  const ctx = createAuthContextInstance(networkFailingClient);
  const result = await ctx.signup('alice', 'alice@test.com', 'SecureP@ss123');
  assert.equal(result, false);
  assert.equal(ctx.getLastToast(), 'Failed to fetch: net::ERR_CONNECTION_REFUSED');
  assert.equal(ctx.isLoggedIn(), false);
});

await runTest('Login handles 401 Invalid credentials object gracefully', async () => {
  mockLocalStorage.clear();
  const invalidCredsClient = {
    signIn: {
      email: async () => ({
        error: { message: 'Invalid email or password', status: 401 },
      }),
    },
  };
  const ctx = createAuthContextInstance(invalidCredsClient);
  const result = await ctx.login('bob@example.com', 'WrongPass');
  assert.equal(result, false);
  assert.equal(ctx.getLastToast(), 'Invalid email or password');
  assert.equal(ctx.isLoggedIn(), false);
});

// ============================================================================
// SUITE 5: HIGH-CONCURRENCY & RACE CONDITIONS
// ============================================================================
console.log('\n--- Suite 5: High Concurrency & Multiple Click Stress ---');

await runTest('50 concurrent sign-up calls resolve cleanly without uncaught exceptions', async () => {
  let callCount = 0;
  const concurrentClient = {
    signUp: {
      email: async ({ email, name }) => {
        callCount++;
        // Introduce small jitter to simulate network latency
        await new Promise((r) => setTimeout(r, Math.random() * 20));
        return {
          data: {
            user: { id: `id_${callCount}`, email, name },
            token: `token_${callCount}`,
          },
        };
      },
    },
  };

  const ctx = createAuthContextInstance(concurrentClient);
  const promises = [];
  for (let i = 0; i < 50; i++) {
    promises.push(ctx.signup(`user_${i}`, `user_${i}@example.com`, 'SecurePass123!'));
  }

  const results = await Promise.all(promises);
  assert.equal(results.length, 50);
  assert.ok(results.every((r) => r === true));
  assert.equal(callCount, 50);
  assert.equal(ctx.isLoggedIn(), true);
  assert.ok(ctx.getUser() !== null);
  // Ensure final state saved in localStorage is valid JSON
  const stored = JSON.parse(mockLocalStorage.getItem('whiteflow_user'));
  assert.ok(stored.id.startsWith('id_'));
});

await runTest('Concurrent mixed login/logout calls maintain coherent state', async () => {
  const concurrentClient = {
    signIn: {
      email: async ({ email }) => ({
        data: { user: { id: 'u_1', email, name: 'User 1' }, token: 't_1' },
      }),
    },
    signOut: async () => {},
  };

  const ctx = createAuthContextInstance(concurrentClient);
  const actions = [];
  for (let i = 0; i < 20; i++) {
    if (i % 2 === 0) {
      actions.push(ctx.login('test@example.com', 'pass'));
    } else {
      actions.push(ctx.logout());
    }
  }

  await Promise.all(actions);
  // Memory state and localStorage must be in complete agreement
  const localVal = mockLocalStorage.getItem('whiteflow_user');
  if (ctx.isLoggedIn()) {
    assert.ok(localVal !== null, 'isLoggedIn is true but localStorage is empty');
    assert.ok(ctx.getUser() !== null);
  } else {
    assert.equal(localVal, null, 'isLoggedIn is false but localStorage is populated');
    assert.equal(ctx.getUser(), null);
  }
});

// ============================================================================
// SUITE 6: REAL @neondatabase/auth SDK CLIENT STRUCTURE VERIFICATION
// ============================================================================
console.log('\n--- Suite 6: Neon Auth Client SDK API Verification ---');

await runTest('createAuthClient with BetterAuthReactAdapter exports React hook useSession and core methods', () => {
  const clientWithAdapter = createAuthClient(
    'https://ep-orange-sea-auveen6w.neonauth.c-10.us-east-1.aws.neon.tech/neondb/auth',
    { adapter: BetterAuthReactAdapter() }
  );
  assert.ok(clientWithAdapter, 'Client not instantiated');
  assert.equal(typeof clientWithAdapter.signUp?.email, 'function', 'signUp.email must be a function');
  assert.equal(typeof clientWithAdapter.signIn?.email, 'function', 'signIn.email must be a function');
  assert.equal(typeof clientWithAdapter.signOut, 'function', 'signOut must be a function');
  assert.equal(typeof clientWithAdapter.getSession, 'function', 'getSession must be a function');
  assert.equal(typeof clientWithAdapter.useSession, 'function', 'useSession with adapter must be a function hook');
});

await runTest('createAuthClient raw without adapter provides reactive atom store for useSession', () => {
  const clientRaw = createAuthClient(
    'https://ep-orange-sea-auveen6w.neonauth.c-10.us-east-1.aws.neon.tech/neondb/auth'
  );
  assert.ok(clientRaw, 'Client not instantiated');
  assert.equal(typeof clientRaw.useSession, 'object', 'Raw useSession must be a store object');
  assert.equal(typeof clientRaw.useSession?.subscribe, 'function', 'Store must have subscribe');
});

// ============================================================================
// SUMMARY
// ============================================================================
console.log('\n====================================================');
console.log(` Summary: ${passedTests}/${totalTests} stress tests PASSED, ${failedTests} FAILED.`);
console.log('====================================================');

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('[CHALLENGER SUCCESS] All stress tests, edge cases, concurrent operations, and schema validations passed.');
  process.exit(0);
}
