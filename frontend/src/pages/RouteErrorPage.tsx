import { Button, Result } from 'antd';

export default function RouteErrorPage() {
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
