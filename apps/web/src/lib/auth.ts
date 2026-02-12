import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { createElement, type ReactNode } from 'react'
import { api } from '@/lib/api'
import type { AuthUser } from '@/types'

interface AuthContextValue {
  user: AuthUser | null
  token: string | null
  isLoading: boolean
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, name: string) => Promise<void>
  loginWithGoogle: (credential: string) => Promise<void>
  logout: () => Promise<void>
  updateUser: (user: AuthUser) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('daemon_token'))
  const [isLoading, setIsLoading] = useState(true)

  // Validate existing token on mount
  useEffect(() => {
    if (!token) {
      setIsLoading(false)
      return
    }

    api
      .me()
      .then((u) => setUser(u))
      .catch(() => {
        localStorage.removeItem('daemon_token')
        setToken(null)
      })
      .finally(() => setIsLoading(false))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const login = useCallback(async (email: string, password: string) => {
    const result = await api.login(email, password)
    localStorage.setItem('daemon_token', result.token)
    setToken(result.token)
    setUser(result.user)
  }, [])

  const register = useCallback(async (email: string, password: string, name: string) => {
    const result = await api.register(email, password, name)
    localStorage.setItem('daemon_token', result.token)
    setToken(result.token)
    setUser(result.user)
  }, [])

  const loginWithGoogle = useCallback(async (credential: string) => {
    const result = await api.loginWithGoogle(credential)
    localStorage.setItem('daemon_token', result.token)
    setToken(result.token)
    setUser(result.user)
  }, [])

  const updateUser = useCallback((u: AuthUser) => {
    setUser(u)
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      // Ignore logout errors
    }
    localStorage.removeItem('daemon_token')
    setToken(null)
    setUser(null)
  }, [])

  const value: AuthContextValue = {
    user,
    token,
    isLoading,
    isAuthenticated: !!user && !!token,
    login,
    register,
    loginWithGoogle,
    logout,
    updateUser,
  }

  return createElement(AuthContext.Provider, { value }, children)
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
