import { useOutletContext } from 'react-router-dom';
import type { AppUser } from './types';

export type AppContextValue = {
  me: AppUser;
  refreshMe: () => void;
};

export function useAppContext(): AppContextValue {
  return useOutletContext<AppContextValue>();
}
