// The company whose vault is being viewed/edited in the Company Vault page (remembered across reloads).
const KEY = 'company_id';
export const getCompanyId = () => localStorage.getItem(KEY) || '';
export const setCompanyId = (id) => (id ? localStorage.setItem(KEY, String(id)) : localStorage.removeItem(KEY));
