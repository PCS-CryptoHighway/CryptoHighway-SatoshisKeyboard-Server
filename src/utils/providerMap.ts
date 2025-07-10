import { Provider } from '../features/user-me/user-me.types';

export const providerMap: Record<string, Provider> = {
  'google.com': Provider.GOOGLE,
  'facebook.com': Provider.FACEBOOK,
  password: Provider.EMAIL,
};
