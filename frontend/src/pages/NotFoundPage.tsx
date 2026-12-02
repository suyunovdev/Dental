import { Button, Result } from 'antd';
import { Link } from 'react-router';

export default function NotFoundPage() {
  return (
    <Result
      status="404"
      title="Sahifa topilmadi"
      subTitle="Bunday sahifa yo'q yoki manzil noto'g'ri yozilgan"
      extra={
        <Link to="/">
          <Button type="primary">Bosh sahifaga</Button>
        </Link>
      }
    />
  );
}
