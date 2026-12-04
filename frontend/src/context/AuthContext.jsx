import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  apiRequest,
  OWNER_TOKEN_KEY,
  CUSTOMER_TOKEN_KEY,
  GUEST_MODE_KEY,
} from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null); // Owner / staff user
  const [business, setBusiness] = useState(null);
  const [customerUser, setCustomerUser] = useState(null);
  const [isGuest, setIsGuest] = useState(() => localStorage.getItem(GUEST_MODE_KEY) === 'true');
  const [systemHealth, setSystemHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshHealth = useCallback(async () => {
    try {
      const h = await apiRequest('/api/health', { skipAuth: true });
      setSystemHealth(h);
    } catch {
      setSystemHealth({ ok: false, db: { connected: false } });
    }
  }, []);

  const loadSession = useCallback(async () => {
    const ownerToken = localStorage.getItem(OWNER_TOKEN_KEY);
    const customerToken = localStorage.getItem(CUSTOMER_TOKEN_KEY);

    const tasks = [];

    if (ownerToken) {
      tasks.push(
        apiRequest('/api/auth/me', { authScope: 'owner' })
          .then((data) => {
            if (data.user && ['owner', 'staff'].includes(data.user.role)) {
              setUser(data.user);
              setBusiness(data.business);
            } else {
              localStorage.removeItem(OWNER_TOKEN_KEY);
            }
          })
          .catch(() => {
            localStorage.removeItem(OWNER_TOKEN_KEY);
            setUser(null);
            setBusiness(null);
          })
      );
    }

    if (customerToken) {
      tasks.push(
        apiRequest('/api/auth/me', { authScope: 'customer' })
          .then((data) => {
            if (data.user && data.user.role === 'customer') {
              setCustomerUser(data.user);
            } else {
              localStorage.removeItem(CUSTOMER_TOKEN_KEY);
            }
          })
          .catch(() => {
            localStorage.removeItem(CUSTOMER_TOKEN_KEY);
            setCustomerUser(null);
          })
      );
    }

    await Promise.all(tasks);
    setLoading(false);
  }, []);

  useEffect(() => {
    refreshHealth();
    loadSession();
  }, [refreshHealth, loadSession]);

  // Owner Auth
  const login = async (email, password) => {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuth: true,
    });
    localStorage.setItem(OWNER_TOKEN_KEY, data.token);
    setUser(data.user);
    setBusiness(data.business);
    return data;
  };

  const register = async (payload) => {
    const data = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuth: true,
    });
    localStorage.setItem(OWNER_TOKEN_KEY, data.token);
    setUser(data.user);
    setBusiness(data.business);
    return data;
  };

  const logout = () => {
    localStorage.removeItem(OWNER_TOKEN_KEY);
    setUser(null);
    setBusiness(null);
  };

  // Customer Auth
  const customerLogin = async (email, password) => {
    const data = await apiRequest('/api/auth/customer/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuth: true,
    });
    localStorage.setItem(CUSTOMER_TOKEN_KEY, data.token);
    localStorage.removeItem(GUEST_MODE_KEY);
    setIsGuest(false);
    setCustomerUser(data.user);
    return data;
  };

  const customerRegister = async (payload) => {
    const data = await apiRequest('/api/auth/customer/register', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuth: true,
    });
    localStorage.setItem(CUSTOMER_TOKEN_KEY, data.token);
    localStorage.removeItem(GUEST_MODE_KEY);
    setIsGuest(false);
    setCustomerUser(data.user);
    return data;
  };

  const customerLogout = () => {
    localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    setCustomerUser(null);
  };

  const continueAsGuest = () => {
    localStorage.setItem(GUEST_MODE_KEY, 'true');
    setIsGuest(true);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        business,
        setBusiness,
        customerUser,
        isGuest,
        systemHealth,
        refreshHealth,
        loading,
        login,
        register,
        logout,
        customerLogin,
        customerRegister,
        customerLogout,
        continueAsGuest,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
