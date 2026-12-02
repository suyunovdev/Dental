import { Button, Result } from 'antd';
import { Link } from 'react-router';

export default function ForbiddenPage() {
  return (
    <Result
      status="403"
      title="Bu bo'limga ruxsatingiz yo'q"
      subTitle="Sizda bu bo'limni ko'rish yoki bu amalni bajarish huquqi yo'q"
      extra={
        <Link to="/">
          <Button type="primary">Bosh sahifaga</Button>
        </Link>
      }
    />
  );
}
