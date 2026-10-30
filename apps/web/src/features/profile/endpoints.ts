export const PROFILE_ENDPOINTS = {
  PROFILE: '/api/v1/user-profile',
  BANKS: '/api/v1/user-profile/banks',
  BANK_ACCOUNTS: '/api/v1/user-profile/bank-accounts',
  CARDS: '/api/v1/user-profile/cards',
  VOUCHERS: '/api/v1/user-profile/vouchers',
  ORDERS: '/api/v1/user-profile/orders',
  NOTIFICATIONS: '/api/v1/user-profile/notifications',
  NOTIFICATIONS_UNREAD_COUNT: '/api/v1/user-profile/notifications/unread-count',
  NOTIFICATIONS_READ_ALL: '/api/v1/user-profile/notifications/read-all',
  ADDRESSES: '/api/v1/user-addresses',
  AVATAR_PRESIGNED_URL: '/api/v1/user-profile/avatar/presigned-url',
} as const;
