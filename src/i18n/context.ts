import { createContext, useContext } from 'react';
import { DICT, type Dict } from './dict';
import type { Lang } from './lang';

export const LangContext = createContext<Lang>('zh');

export const useLang = (): Lang => useContext(LangContext);

/** 目前語言的介面文字 */
export const useT = (): Dict => DICT[useContext(LangContext)];
