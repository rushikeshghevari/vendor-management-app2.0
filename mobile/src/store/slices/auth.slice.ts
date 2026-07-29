import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AuthenticatedUser } from '@app-types/index';

/**
 * Session state only — `user`/`isAuthenticated` are the whole persisted
 * slice (see `store/persistConfig.ts`'s `whitelist: ['auth']`). Tokens are
 * deliberately NOT stored here: they live in SecureStore only (see
 * `services/secure-storage.service.ts` + `api/axiosInstance.ts`), so a
 * secret never ends up sitting in plaintext AsyncStorage via
 * redux-persist. `modules/auth`'s RTK Query endpoints dispatch these
 * reducers on login/logout/session-restore success.
 */
export interface AuthState {
  user: AuthenticatedUser | null;
  isAuthenticated: boolean;
}

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials: (state, action: PayloadAction<{ user: AuthenticatedUser }>) => {
      state.user = action.payload.user;
      state.isAuthenticated = true;
    },
    clearCredentials: (state) => {
      state.user = null;
      state.isAuthenticated = false;
    },
  },
});

export const { setCredentials, clearCredentials } = authSlice.actions;
export default authSlice.reducer;
