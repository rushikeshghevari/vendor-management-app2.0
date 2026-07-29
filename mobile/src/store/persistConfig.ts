import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PersistConfig } from 'redux-persist';
import { StorageKeys } from '@constants/index';
import type { RootState } from './rootReducer';

/**
 * Only `auth` is persisted — RTK Query's cache (`baseApi.reducerPath`)
 * is intentionally excluded so server data is always refetched fresh on
 * app start rather than served stale from disk.
 */
export const persistConfig: PersistConfig<RootState> = {
  key: StorageKeys.REDUX_PERSIST_ROOT,
  storage: AsyncStorage,
  whitelist: ['auth', 'vendorAuth'],
};
