import { useState, type SyntheticEvent } from 'react';

import { useAuthStore } from '@/entities/session';
import { useLogin } from '@/features/auth';
import { Alert, Button, Dialog, Input } from '@/shared/ui';

const FORM_ID = 'simulator-login';

/**
 * Signs in without leaving the simulator. The shipment API answers only a full
 * `PLATFORM_ADMIN`, so an account that signed in without that right is told so
 * here instead of meeting a bare 403. The caller unmounts it once access is granted.
 */
export function SimulatorLoginDialog({ onClose }: { onClose: () => void }) {
  const login = useLogin();
  const currentEmail = useAuthStore((state) => state.user?.email);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function handleSubmit(event: SyntheticEvent): void {
    event.preventDefault();
    login.mutate({ email: email.trim(), password });
  }

  return (
    <Dialog
      title="Đăng nhập simulator"
      closeLabel="Đóng"
      closeOnOverlayClick={false}
      width="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Để sau
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            disabled={email.trim() === '' || password === ''}
            isLoading={login.isPending}
          >
            Đăng nhập
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={handleSubmit} className="flex flex-col gap-4">
        <p className="text-body text-muted-foreground">
          Dùng tài khoản quản trị sàn để xem và giao vận đơn.
        </p>
        {login.isError ? (
          <Alert>
            {login.error.status === 401
              ? 'Email hoặc mật khẩu không đúng.'
              : login.error.message || 'Không đăng nhập được. Thử lại sau.'}
          </Alert>
        ) : currentEmail === undefined ? null : (
          <Alert tone="warning">
            {`Tài khoản ${currentEmail} không có quyền dùng simulator. Đăng nhập tài khoản khác.`}
          </Alert>
        )}
        <Input
          label="Email"
          type="email"
          autoComplete="username"
          isRequired
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
          }}
        />
        <Input
          label="Mật khẩu"
          type="password"
          autoComplete="current-password"
          isRequired
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
      </form>
    </Dialog>
  );
}
