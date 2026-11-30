import type { Book } from '@/types/book';

export const LOCAL_BOOKS_KEY = 'library-local-books';
export const LOCAL_MEMBERS_KEY = 'library-local-members';
export const LOCAL_TRANSACTIONS_KEY = 'library-local-transactions';

export const getLocalBooks = (): Book[] => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_BOOKS_KEY) || '[]');
  } catch {
    return [];
  }
};

export const saveLocalBooks = (books: Book[]) => {
  localStorage.setItem(LOCAL_BOOKS_KEY, JSON.stringify(books));
};

export interface LocalMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  joinDate: string;
  booksBorrowed: number;
}

export const getLocalMembers = (): LocalMember[] => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_MEMBERS_KEY) || '[]');
  } catch {
    return [];
  }
};

export const saveLocalMembers = (members: LocalMember[]) => {
  localStorage.setItem(LOCAL_MEMBERS_KEY, JSON.stringify(members));
};

export interface LocalTransaction {
  id: string;
  bookTitle: string;
  memberName: string;
  borrowDate: string;
  dueDate: string;
  returnDate?: string;
  status: 'borrowed' | 'returned' | 'overdue';
}

export const getLocalTransactions = (): LocalTransaction[] => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_TRANSACTIONS_KEY) || '[]');
  } catch {
    return [];
  }
};

export const saveLocalTransactions = (transactions: LocalTransaction[]) => {
  localStorage.setItem(LOCAL_TRANSACTIONS_KEY, JSON.stringify(transactions));
};

export const isNetworkError = (error: unknown) => {
  const message = String((error as { message?: string })?.message || error || '').toLowerCase();
  return message.includes('fetch') || message.includes('network') || message.includes('failed') || message.includes('load');
};
