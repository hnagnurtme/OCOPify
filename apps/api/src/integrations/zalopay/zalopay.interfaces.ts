export interface ZalopayCreateOrderRequest {
  app_id: number;
  app_user: string;
  app_time: number;
  amount: number;
  app_trans_id: string;
  embed_data: string;
  item: string;
  description: string;
  bank_code?: string;
  callback_url: string;
  mac: string;
}

export interface ZalopayCreateOrderResponse {
  return_code: number;
  return_message: string;
  sub_return_code: number;
  sub_return_message: string;
  order_url?: string;
  zp_trans_token?: string;
  order_token?: string;
}

export interface ZalopayQueryOrderRequest {
  app_id: number;
  app_trans_id: string;
  mac: string;
}

export interface ZalopayQueryOrderResponse {
  return_code: number;
  return_message: string;
  sub_return_code: number;
  sub_return_message: string;
  is_processing: boolean;
  amount: number;
  zp_trans_id: number | string;
  server_time: number;
  discount_amount?: number;
  zp_trans_token?: string;
}

export interface ZalopayWebhookData {
  app_id: number;
  app_trans_id: string;
  app_time: number;
  app_user: string;
  amount: number;
  embed_data: string;
  item: string;
  zp_trans_id: number | string;
  server_time: number;
  channel: number;
  merchant_user_id?: string;
}

export interface ZalopayWebhookPayload {
  data: string;
  mac: string;
  type: number;
}

export interface ZalopayWebhookAckResponse {
  return_code: number;
  return_message: string;
}
