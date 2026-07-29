import { configureStore } from '@reduxjs/toolkit';
import {
  persistReducer,
  persistStore,
  FLUSH,
  REHYDRATE,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
} from 'redux-persist';
import { setupListeners } from '@reduxjs/toolkit/query';
import { baseApi } from '@api/index';
import { setOnAuthFailure } from '@api/axiosInstance';
import { rootReducer } from './rootReducer';
import { persistConfig } from './persistConfig';
import { clearCredentials } from './slices/auth.slice';

const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }).concat(baseApi.middleware),
});

export const persistor = persistStore(store);

// Enables RTK Query's refetchOnFocus/refetchOnReconnect behavior.
setupListeners(store.dispatch);

// Closes the loop with axiosInstance's refresh-failure callback (see
// api/axiosInstance.ts) without that module importing the store directly.
setOnAuthFailure(() => {
  store.dispatch(clearCredentials());
  store.dispatch(baseApi.util.resetApiState());
});



export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = typeof store.dispatch;
