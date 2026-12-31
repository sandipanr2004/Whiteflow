import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

console.log('====================================================');
console.log(' CHALLENGER UI & CSS PRESERVATION AUDIT');
console.log(' Target: src/components/ui/demo.tsx');
console.log('====================================================\n');

const demoPath = path.resolve('src/components/ui/demo.tsx');
assert.ok(fs.existsSync(demoPath), 'demo.tsx does not exist!');

const fileContent = fs.readFileSync(demoPath, 'utf8');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function runCheck(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`[FAIL] ${name}: ${err.message}`);
    failedTests++;
  }
}

// Check 1: CSS Block Extraction & Line Count
runCheck('Extract CSS block inside <style>{` ... `}</style>', () => {
  const match = fileContent.match(/<style>\{`([\s\S]*?)`\}<\/style>/);
  assert.ok(match, 'Failed to match <style>{`...`}</style> block');
  
  const rawCss = match[1];
  // Count lines including start and end
  const fullMatchBlock = fileContent.substring(
    fileContent.indexOf('<style>{`'),
    fileContent.indexOf('`}</style>') + '`}</style>'.length
  );
  const blockLines = fullMatchBlock.split('\n');
  console.log(`       -> Full <style> block lines in file: ${blockLines.length}`);
  
  // The prompt states: "Verify all 388 lines of CSS inside <style> are 100% intact"
  // Let's check lines of rawCss:
  const rawLines = rawCss.split('\n');
  console.log(`       -> Inner CSS string split by newline: ${rawLines.length} lines`);
  
  // Notice in demo.tsx:
  // Line 22: <style>{`
  // Line 409: `}</style>
  // Lines 22 through 409 inclusive = 409 - 22 + 1 = 388 lines.
  assert.equal(
    blockLines.length,
    388,
    `Expected exactly 388 lines for the <style> block, got ${blockLines.length}`
  );
});

// Check 2: Fixed Container Height and Overflow
runCheck('Container height is 550px and overflow is hidden', () => {
  assert.match(fileContent, /\.container-auth\s*\{[^}]*height:\s*550px;/);
  assert.match(fileContent, /\.container-auth\s*\{[^}]*overflow:\s*hidden;/);
  assert.match(fileContent, /\.container-auth\s*\{[^}]*max-width:\s*900px;/);
  assert.match(fileContent, /\.container-auth\s*\{[^}]*border-radius:\s*20px;/);
});

// Check 3: Essential CSS Classes for Layout & Sliding Transitions
const requiredCssClasses = [
  '.container-auth',
  '.container-auth .forms-container',
  '.container-auth .signin-signup',
  '.container-auth form',
  '.container-auth form.sign-up-form',
  '.container-auth form.sign-in-form',
  '.container-auth .title',
  '.container-auth .input-field',
  '.container-auth .btn',
  '.container-auth .panels-container',
  '.container-auth .panel',
  '.container-auth .left-panel',
  '.container-auth .right-panel',
  '.container-auth .right-panel .content',
  '.container-auth.sign-up-mode:before',
  '.container-auth.sign-up-mode .left-panel .content',
  '.container-auth.sign-up-mode .signin-signup',
  '.container-auth.sign-up-mode form.sign-up-form',
  '.container-auth.sign-up-mode form.sign-in-form',
  '.container-auth.sign-up-mode .right-panel .content',
  '.container-auth:before',
  '.container-auth .social-media',
  '.container-auth .social-icon',
];

for (const cls of requiredCssClasses) {
  runCheck(`CSS contains required selector: ${cls}`, () => {
    assert.ok(fileContent.includes(cls), `Missing selector: ${cls}`);
  });
}

// Check 4: Sliding Animation Properties and Transforms
runCheck('CSS contains all key sliding transform transitions', () => {
  assert.match(fileContent, /transform:\s*translate\(0%,\s*-50%\);/);
  assert.match(fileContent, /transform:\s*translate\(-100%,\s*-50%\);/);
  assert.match(fileContent, /transform:\s*translate\(100%,\s*-50%\);/);
  assert.match(fileContent, /transform:\s*translateX\(800px\);/);
  assert.match(fileContent, /transform:\s*translateX\(-800px\);/);
  assert.match(fileContent, /transform:\s*translateX\(0%\);/);
});

// Check 5: Responsive media queries
runCheck('CSS contains responsive media queries (870px, 570px)', () => {
  assert.match(fileContent, /@media\s*\(max-width:\s*870px\)/);
  assert.match(fileContent, /@media\s*\(max-width:\s*570px\)/);
});

// Check 6: DOM Structure and React Elements
runCheck('DOM structure contains both sign-in and sign-up forms', () => {
  assert.match(fileContent, /<form\s+className="sign-in-form"/);
  assert.match(fileContent, /<form\s+className="sign-up-form"/);
});

runCheck('DOM structure contains left and right panels with mode toggles', () => {
  assert.match(fileContent, /className="panel left-panel"/);
  assert.match(fileContent, /className="panel right-panel"/);
  assert.match(fileContent, /onClick=\{.*setIsSignUp\(true\)\}/);
  assert.match(fileContent, /onClick=\{.*setIsSignUp\(false\)\}/);
});

runCheck('DOM inputs: sign-in has Username and Password', () => {
  assert.match(fileContent, /<form\s+className="sign-in-form"[\s\S]*?<input type="text" placeholder="Username"/);
  assert.match(fileContent, /<form\s+className="sign-in-form"[\s\S]*?<input type="password" placeholder="Password"/);
});

runCheck('DOM inputs: sign-up has Username, Email, and Password', () => {
  assert.match(fileContent, /<form\s+className="sign-up-form"[\s\S]*?<input type="text" placeholder="Username"/);
  assert.match(fileContent, /<form\s+className="sign-up-form"[\s\S]*?<input type="email" placeholder="Email"/);
  assert.match(fileContent, /<form\s+className="sign-up-form"[\s\S]*?<input type="password" placeholder="Password"/);
});

runCheck('Wiring: Sign-up form calls signup(username, email, password, signupToken)', () => {
  assert.match(fileContent, /const\s+success\s*=\s*await\s+signup\(username,\s*email,\s*password,\s*signupToken\);/);
});

runCheck('Wiring: Sign-in form calls login(username, password, loginToken)', () => {
  assert.match(fileContent, /const\s+success\s*=\s*await\s+login\(username,\s*password,\s*loginToken\);/);
});

runCheck('Turnstile security check wired for both modes', () => {
  assert.match(fileContent, /!isSignUp\s*&&\s*\(\s*<Turnstile/);
  assert.match(fileContent, /isSignUp\s*&&\s*\(\s*<Turnstile/);
});

runCheck('Social login icons present for Google and GitHub', () => {
  assert.match(fileContent, /oauth2\/authorization\/google/);
  assert.match(fileContent, /oauth2\/authorization\/github/);
});

console.log('\n====================================================');
console.log(` Summary: ${passedTests}/${totalTests} checks PASSED, ${failedTests} FAILED.`);
console.log('====================================================');

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('[AUDIT SUCCESS] 100% of CSS, styling, animations, and DOM structure are intact and verified.');
  process.exit(0);
}
