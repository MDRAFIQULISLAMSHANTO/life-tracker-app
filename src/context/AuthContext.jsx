'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  verifyBeforeUpdateEmail,
  signInWithPopup,
  signInWithPhoneNumber,
  signOut as firebaseSignOut,
  onAuthStateChanged,
} from 'firebase/auth'
import { auth, googleProvider } from '../lib/firebase'

const AuthContext = createContext({})

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  // Firebase changes the user object in place, so React needs telling.
  const [, setRefreshes] = useState(0)

  useEffect(() => {
    if (!auth) {
      setLoading(false)
      return
    }

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user)
      setLoading(false)
    })

    return () => unsubscribe()
  }, [])

  const login = async (email, password) => {
    if (!auth) {
      return { user: null, error: 'Firebase is not configured. Please set up your .env.local file.' }
    }
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password)
      return { user: userCredential.user, error: null }
    } catch (error) {
      return { user: null, error: error.message }
    }
  }

  const signup = async (email, password) => {
    if (!auth) {
      return { user: null, error: 'Firebase is not configured. Please set up your .env.local file.' }
    }
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password)
      return { user: userCredential.user, error: null }
    } catch (error) {
      return { user: null, error: error.message }
    }
  }

  const loginWithGoogle = async () => {
    if (!auth || !googleProvider) {
      return { user: null, error: 'Firebase is not configured. Please set up your .env.local file.' }
    }
    try {
      const result = await signInWithPopup(auth, googleProvider)
      return { user: result.user, error: null }
    } catch (error) {
      return { user: null, error: error.message }
    }
  }

  const loginWithPhone = async (phoneNumber, recaptchaVerifier) => {
    try {
      const confirmationResult = await signInWithPhoneNumber(auth, phoneNumber, recaptchaVerifier)
      return { confirmationResult, error: null }
    } catch (error) {
      return { confirmationResult: null, error: error.message }
    }
  }

  const verifyOTP = async (confirmationResult, otp) => {
    try {
      const userCredential = await confirmationResult.confirm(otp)
      return { user: userCredential.user, error: null }
    } catch (error) {
      return { user: null, error: error.message }
    }
  }

  const logout = async () => {
    if (!auth) {
      return { error: 'Firebase is not configured.' }
    }
    try {
      await firebaseSignOut(auth)
      return { error: null }
    } catch (error) {
      return { error: error.message }
    }
  }

  /** Firebase sends the message itself; it is only needed to accept a project invite. */
  const sendVerification = async () => {
    try {
      await sendEmailVerification(auth.currentUser)
      return { error: null }
    } catch (error) {
      return { error: error.code === 'auth/too-many-requests' ? 'An email was sent recently. Wait a few minutes and try again.' : 'Could not send the email. Please try again.' }
    }
  }
  /** For phone accounts. The address is added only once the link in the email is opened. */
  const addEmail = async (email) => {
    try {
      await verifyBeforeUpdateEmail(auth.currentUser, email)
      return { error: null }
    } catch (error) {
      return {
        error: {
          'auth/email-already-in-use': 'This address already has a Livio account. Log out, then log in with it.',
          'auth/invalid-email': 'That email address looks wrong.',
          'auth/invalid-new-email': 'That email address looks wrong.',
          'auth/requires-recent-login': 'To keep your account safe, log out, log in again, then add the email.',
          'auth/user-token-expired': 'Your login has ended. Log in again, then add the email.',
          'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
        }[error.code] || 'Could not send the email. Please try again.',
      }
    }
  }
  /**
   * Picks up an email address confirmed in another tab. Adding an address ends
   * the current login, so `signedOut` can come back true: log in again.
   */
  const refreshUser = async () => {
    try {
      await auth?.currentUser?.reload()
      await auth?.currentUser?.getIdToken(true)
    } catch (error) {
      if (['auth/user-token-expired', 'auth/invalid-user-token'].includes(error?.code)) {
        await firebaseSignOut(auth).catch(() => {})
        return { signedOut: true }
      }
      // Offline: the next try picks it up.
    }
    setRefreshes((n) => n + 1)
    return { signedOut: false }
  }

  const value = {
    user,
    loading,
    login,
    signup,
    loginWithGoogle,
    loginWithPhone,
    verifyOTP,
    logout,
    sendVerification,
    addEmail,
    refreshUser,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
