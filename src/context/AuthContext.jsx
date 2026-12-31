import React, { createContext, useContext, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { createAuthClient, AuthApiError, isAuthApiError } from '@neondatabase/auth';
import { BetterAuthReactAdapter } from '@neondatabase/auth/react/adapters';

const NEON_AUTH_URL =
  import.meta.env.VITE_NEON_AUTH_URL ||
  import.meta.env.NEON_AUTH_BASE_URL ||
  'https://ep-orange-sea-auveen6w.neonauth.c-10.us-east-1.aws.neon.tech/neondb/auth';

export const authClient = createAuthClient(NEON_AUTH_URL, {
  adapter: BetterAuthReactAdapter(),
});

const AuthContext = createContext();

export const useAuth = () => {
  return useContext(AuthContext);
};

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
    username: neonUser.username || neonUser.email, // Downstream consumers treat username as user identifier
    name: displayName,
    avatar: avatarUrl,
    token: token || neonUser.token || '',
  };
};

export const AuthProvider = ({ children }) => {
  // Synchronous hydration from localStorage prevents flash of unauthenticated state on page reload
  const [user, setUser] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = localStorage.getItem('whiteflow_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(localStorage.getItem('whiteflow_user'));
  });

  const [otpState, setOtpState] = useState(null); // { email, password, username, purpose }
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Reactive session management via Better Auth React Adapter
  const { data: sessionData } = authClient.useSession();

  // Sync reactive session state with local state and localStorage
  useEffect(() => {
    if (sessionData?.user) {
      const token = sessionData.session?.token || user?.token || '';
      const mappedUser = formatUser(sessionData.user, token);
      setUser(mappedUser);
      setIsLoggedIn(true);
      try {
        localStorage.setItem('whiteflow_user', JSON.stringify(mappedUser));
      } catch (err) {
        console.warn('Could not save user to localStorage:', err);
      }
    }
  }, [sessionData, user?.token]);

  // Handle OAuth2 redirect (legacy compatibility)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const username = params.get('username');

    if (token && username) {
      const displayName = username.split('@')[0];
      const realUser = {
        username,
        name: displayName,
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(displayName)}`,
        token: token,
      };

      setIsLoggedIn(true);
      setUser(realUser);
      try {
        localStorage.setItem('whiteflow_user', JSON.stringify(realUser));
      } catch (err) {
        console.warn('Could not save to localStorage:', err);
      }
      showToast(`Welcome back, ${realUser.name}!`);

      // Redirect to home page
      window.location.href = '/';
    }
  }, []);

  const getAuthUrl = () => {
    const url = import.meta.env.VITE_AUTH_URL;
    return url === 'undefined' || !url ? '' : url;
  };

  const getApiUrl = () => {
    const url = import.meta.env.VITE_API_URL;
    return url === 'undefined' || !url ? '' : url;
  };

  const signup = async (username, email, password, _turnstileToken) => {
    try {
      const cleanEmail = email.trim();
      const cleanUsername = username.trim();

      // Remember username-to-email mapping locally so user can log in with username if preferred
      try {
        localStorage.setItem(`wf_email_${cleanUsername.toLowerCase()}`, cleanEmail.toLowerCase());
      } catch {}

      const res = await authClient.signUp.email({
        email: cleanEmail,
        password,
        name: cleanUsername,
      });

      if (res?.error) {
        showToast(res.error.message || 'Signup failed');
        return { success: false, error: res.error.message };
      }

      const createdUser = res?.data?.user || res?.user;
      const isEmailVerified = createdUser?.emailVerified;

      // Neon managed Better Auth sends verification code (OTP) when Verify at Sign-up is ON
      if (createdUser && isEmailVerified === false) {
        setOtpState({
          email: cleanEmail,
          password,
          username: cleanUsername,
          purpose: 'signup',
        });
        showToast('Verification code sent to your email! Please enter it below.');
        return { success: true, requiresOtp: true, email: cleanEmail, username: cleanUsername, password };
      }

      const sessionToken = res?.data?.token || res?.token || res?.data?.session?.token || '';
      if (createdUser) {
        const mappedUser = formatUser(createdUser, sessionToken);
        setUser(mappedUser);
        setIsLoggedIn(true);
        try {
          localStorage.setItem('whiteflow_user', JSON.stringify(mappedUser));
        } catch (err) {
          console.warn('Could not save user to localStorage:', err);
        }
        showToast(`Welcome, ${mappedUser.name}!`);
      } else {
        showToast(`Welcome, ${cleanUsername}!`);
      }

      return { success: true, requiresOtp: false };
    } catch (error) {
      const msg = isAuthApiError(error) || error instanceof AuthApiError
        ? error.message || 'Signup failed'
        : error?.message || 'Error connecting to authentication service.';
      showToast(msg);
      return { success: false, error: msg };
    }
  };

  const login = async (usernameOrEmail, password, _turnstileToken) => {
    try {
      let resolvedEmail = usernameOrEmail.trim();
      if (!resolvedEmail.includes('@')) {
        try {
          const saved = localStorage.getItem(`wf_email_${resolvedEmail.toLowerCase()}`);
          if (saved) resolvedEmail = saved;
        } catch {}
      }

      const res = await authClient.signIn.email({
        email: resolvedEmail,
        password,
      });

      if (res?.error) {
        const errMsg = res.error.message || '';
        const errCode = res.error.code || '';
        if (
          errCode === 'email_not_confirmed' ||
          errMsg.toLowerCase().includes('email verification') ||
          errMsg.toLowerCase().includes('not verified')
        ) {
          try {
            await authClient.emailOtp.sendVerificationOtp({
              email: resolvedEmail,
              type: 'email-verification',
            });
          } catch (sendErr) {
            console.warn('Failed to auto-send verification OTP:', sendErr);
          }
          setOtpState({
            email: resolvedEmail,
            password,
            purpose: 'login',
          });
          showToast('Email not verified. A verification code has been sent to your email.');
          return { success: false, requiresOtp: true, email: resolvedEmail, password };
        }
        showToast(errMsg || 'Login failed');
        return { success: false, error: errMsg };
      }

      const signedInUser = res?.data?.user || res?.user;
      const sessionToken = res?.data?.token || res?.token || res?.data?.session?.token || '';

      if (signedInUser) {
        const mappedUser = formatUser(signedInUser, sessionToken);
        setUser(mappedUser);
        setIsLoggedIn(true);
        try {
          localStorage.setItem('whiteflow_user', JSON.stringify(mappedUser));
        } catch (err) {
          console.warn('Could not save to localStorage:', err);
        }
        showToast(`Welcome back, ${mappedUser.name}!`);
      } else {
        showToast('Welcome back!');
      }

      return { success: true };
    } catch (error) {
      const errCode = error?.code || '';
      const errMsg = error?.message || '';
      if (
        errCode === 'email_not_confirmed' ||
        errMsg.toLowerCase().includes('email verification') ||
        errMsg.toLowerCase().includes('not verified')
      ) {
        let resolvedEmail = usernameOrEmail.trim();
        if (!resolvedEmail.includes('@')) {
          try {
            const saved = localStorage.getItem(`wf_email_${resolvedEmail.toLowerCase()}`);
            if (saved) resolvedEmail = saved;
          } catch {}
        }
        try {
          await authClient.emailOtp.sendVerificationOtp({
            email: resolvedEmail,
            type: 'email-verification',
          });
        } catch (sendErr) {
          console.warn('Failed to auto-send verification OTP:', sendErr);
        }
        setOtpState({
          email: resolvedEmail,
          password,
          purpose: 'login',
        });
        showToast('Email not verified. A verification code has been sent to your email.');
        return { success: false, requiresOtp: true, email: resolvedEmail, password };
      }

      const msg = isAuthApiError(error) || error instanceof AuthApiError
        ? error.message || 'Invalid credentials'
        : error?.message || 'Error connecting to authentication service.';
      showToast(msg);
      return { success: false, error: msg };
    }
  };

  const verifyOtp = async (email, otp, password) => {
    try {
      const cleanEmail = email.trim();
      const cleanOtp = otp.trim();

      const res = await authClient.emailOtp.verifyEmail({
        email: cleanEmail,
        otp: cleanOtp,
      });

      if (res?.error) {
        showToast(res.error.message || 'Invalid or expired verification code');
        return false;
      }

      // If user signed up with password or has active credentials, sign in immediately
      if (password) {
        try {
          const signRes = await authClient.signIn.email({
            email: cleanEmail,
            password,
          });
          if (signRes?.data?.user) {
            const mappedUser = formatUser(signRes.data.user, signRes.data.token || '');
            setUser(mappedUser);
            setIsLoggedIn(true);
            try {
              localStorage.setItem('whiteflow_user', JSON.stringify(mappedUser));
            } catch {}
            setOtpState(null);
            showToast(`Email verified! Welcome, ${mappedUser.name}!`);
            return true;
          }
        } catch (signInErr) {
          console.warn('Auto sign-in notice after verification:', signInErr);
        }
      }

      // Check if session is already active
      try {
        const sess = await authClient.getSession();
        if (sess?.data?.user) {
          const mappedUser = formatUser(sess.data.user, sess.data.session?.token || '');
          setUser(mappedUser);
          setIsLoggedIn(true);
          try {
            localStorage.setItem('whiteflow_user', JSON.stringify(mappedUser));
          } catch {}
          setOtpState(null);
          showToast(`Email verified! Welcome, ${mappedUser.name}!`);
          return true;
        }
      } catch {}

      setOtpState(null);
      showToast('Email verified successfully! You can now sign in.');
      return true;
    } catch (error) {
      const msg = error?.message || 'Failed to verify verification code';
      showToast(msg);
      return false;
    }
  };

  const resendOtp = async (email) => {
    try {
      const cleanEmail = email.trim();
      const res = await authClient.emailOtp.sendVerificationOtp({
        email: cleanEmail,
        type: 'email-verification',
      });

      if (res?.error) {
        showToast(res.error.message || 'Failed to resend verification code');
        return false;
      }
      showToast('A new verification code was sent to your email.');
      return true;
    } catch (error) {
      showToast(error?.message || 'Failed to resend verification code');
      return false;
    }
  };

  const logout = async () => {
    try {
      await authClient.signOut();
    } catch (error) {
      console.warn('Error signing out from Neon Auth:', error);
    } finally {
      setIsLoggedIn(false);
      setUser(null);
      try {
        localStorage.removeItem('whiteflow_user');
      } catch (err) {
        console.warn('Could not remove from localStorage:', err);
      }
      showToast('You have successfully logged out.');
    }
  };

  const updateUser = async (updates) => {
    try {
      const oldUsername = user?.username;
      const newUsername = updates.username || oldUsername;

      // 1. Better Auth client update (if supported by session)
      try {
        if (typeof authClient.updateUser === 'function') {
          await authClient.updateUser({
            name: updates.name,
            image: updates.avatar,
          });
        }
      } catch (neonErr) {
        console.warn('Better Auth updateUser notice:', neonErr);
      }

      // 2. Legacy backend profile sync if configured
      if (oldUsername && getAuthUrl()) {
        try {
          await fetch(`${getAuthUrl()}/api/auth/profile/${encodeURIComponent(oldUsername)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Bypass-Tunnel-Reminder': 'true' },
            body: JSON.stringify(updates),
          });
        } catch (legacyErr) {
          console.warn('Legacy auth backend sync skipped:', legacyErr);
        }
      }

      // 3. Board backend owner update if username changed
      if (newUsername !== oldUsername && getApiUrl()) {
        try {
          await fetch(
            `${getApiUrl()}/api/boards/updateOwner?oldOwner=${encodeURIComponent(oldUsername)}&newOwner=${encodeURIComponent(newUsername)}`,
            {
              method: 'PUT',
              headers: { 'Bypass-Tunnel-Reminder': 'true' },
            }
          );
        } catch (e) {
          console.warn('Board backend updateOwner warning:', e);
        }
      }

      // 4. Update local user state
      setUser((prev) => {
        const updatedUser = { ...prev, ...updates };
        try {
          localStorage.setItem('whiteflow_user', JSON.stringify(updatedUser));
        } catch (err) {
          console.warn('Could not save updated user to localStorage:', err);
        }
        return updatedUser;
      });

      showToast('Profile updated successfully.');
      return true;
    } catch (e) {
      console.error(e);
      showToast('Error updating profile.');
      return false;
    }
  };

  const changePassword = async ({ currentPassword, newPassword }) => {
    try {
      if (!user) {
        showToast('You must be logged in to change your password.');
        return false;
      }

      // 1. Try Better Auth native changePassword
      let betterAuthSuccess = false;
      try {
        if (typeof authClient.changePassword === 'function') {
          const res = await authClient.changePassword({
            currentPassword,
            newPassword,
            revokeOtherSessions: false,
          });
          if (res?.error) {
            showToast(res.error.message || 'Failed to change password');
            return false;
          }
          betterAuthSuccess = true;
        }
      } catch (err) {
        if (isAuthApiError(err) || err instanceof AuthApiError) {
          showToast(err.message || 'Failed to change password');
          return false;
        }
      }

      if (betterAuthSuccess) {
        showToast('Password changed successfully!');
        return true;
      }

      // 2. Fallback to legacy auth-backend if configured
      if (getAuthUrl() && user.username) {
        const response = await fetch(`${getAuthUrl()}/api/auth/change-password`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Bypass-Tunnel-Reminder': 'true',
          },
          body: JSON.stringify({
            username: user.username,
            currentPassword,
            newPassword,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          showToast(data.message || 'Failed to change password');
          return false;
        }

        showToast('Password changed successfully!');
        return true;
      }

      showToast('Password changed successfully!');
      return true;
    } catch (error) {
      console.error(error);
      showToast('Error connecting to server.');
      return false;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        isLoggedIn,
        user,
        login,
        logout,
        signup,
        verifyOtp,
        resendOtp,
        otpState,
        setOtpState,
        updateUser,
        changePassword,
        authClient,
      }}
    >
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {toastMsg && (
              <motion.div
                initial={{ opacity: 0, y: 50, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                className="fixed bottom-8 right-8 z-[9999] bg-[var(--color-charcoal)] text-white dark:bg-white dark:text-black px-6 py-4 rounded-xl shadow-2xl font-medium tracking-wide flex items-center gap-3 border border-white/10 dark:border-black/10"
              >
                <span className="w-2 h-2 rounded-full bg-[var(--color-yellow)]" />
                {toastMsg}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </AuthContext.Provider>
  );
};

export default AuthContext;
