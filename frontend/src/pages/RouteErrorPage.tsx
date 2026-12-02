import { Button, Result } from 'antd';
import { useRouteError } from 'react-router';

export default function RouteErrorPage() {
  const error = useRouteError();
  // Xatoning sababi konsolda ko'rinsin (Sentry yo'q)
  console.error('[route xatosi]', error);
  return (
    <Result
      status="error"
      title="Nimadir buzildi"
      subTitle="Sahifani qayta yuklab ko'ring. Xato takrorlansa, guruhga yozing"
      extra={
        <Button type="primary" onClick={() => window.location.reload()}>
          Qayta yuklash
        </Button>
      }
    />
  );
}
