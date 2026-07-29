import { combineReducers } from '@reduxjs/toolkit';
import { baseApi } from '@api/index';
import authReducer from './slices/auth.slice';

export const rootReducer = combineReducers({
  auth: authReducer,
  [baseApi.reducerPath]: baseApi.reducer,
});

export type RootState = ReturnType<typeof rootReducer>;
