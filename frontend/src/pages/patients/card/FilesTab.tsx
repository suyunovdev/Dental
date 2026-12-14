import { useState } from 'react';
import {
  App,
  Button,
  Card,
  Empty,
  Flex,
  Image,
  Input,
  Popconfirm,
  Progress,
  Segmented,
  Spin,
  Typography,
  Upload,
} from 'antd';
import { DeleteOutlined, FilePdfOutlined, InboxOutlined } from '@ant-design/icons';
import dayjs from '@/lib/dayjs';
import { getErrorMessage } from '@/api/client';
import {
  ACCEPTED_FILES,
  MAX_UPLOAD_MB,
  fetchFileBlob,
  useAuthorizedBlobUrl,
  useDeleteFile,
  usePatientFiles,
  useUploadFile,
  type FileKind,
  type PatientFile,
} from '@/api/files';
import { FILE_KIND_MAP } from '@/lib/labels';
import { TabState } from './TabState';

const sizeText = (b: number) =>
  b >= 1024 * 1024
    ? `${(b / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(b / 1024))} KB`;

/** Rasm miniatyurasi: blob URL token bilan olinadi, yopilganda revoke */
function Thumb({ file }: { file: PatientFile }) {
  const { url, error, loading } = useAuthorizedBlobUrl(file.id);
  if (loading)
    return (
      <Flex style={{ width: 160, height: 120 }} align="center" justify="center">
        <Spin />
      </Flex>
    );
  if (error || !url) return <Typography.Text type="danger">Ochilmadi</Typography.Text>;
  return (
    <Image
      src={url}
      width={160}
      height={120}
      style={{ objectFit: 'cover', borderRadius: 8 }}
      alt={file.originalName}
    />
  );
}

/** Fayllar (T-42, 3–4-band): yuklash va ko'rish. O'chirish — faqat ADMIN */
export function FilesTab({ patientId, canDelete }: { patientId: number; canDelete: boolean }) {
  const { message } = App.useApp();
  const files = usePatientFiles(patientId);
  const upload = useUploadFile(patientId);
  const remove = useDeleteFile(patientId);
  const [kind, setKind] = useState<FileKind>('XRAY');
  const [note, setNote] = useState('');
  const [progress, setProgress] = useState<number | null>(null);

  const openPdf = async (f: PatientFile) => {
    // Oyna darhol ochiladi (popup bloklanmasin), blob tayyor bo'lgach unga yo'naltiriladi
    const win = window.open('', '_blank');
    try {
      const url = URL.createObjectURL(await fetchFileBlob(f.id));
      if (win) win.location.replace(url);
      else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      win?.close();
      message.error(getErrorMessage(e));
    }
  };

  const images = (files.data ?? []).filter((f) => f.mimeType.startsWith('image/'));
  const docs = (files.data ?? []).filter((f) => !f.mimeType.startsWith('image/'));

  const meta = (f: PatientFile) => (
    <div style={{ width: 160 }}>
      <Typography.Text strong style={{ fontSize: 12 }}>
        {FILE_KIND_MAP[f.kind].label}
      </Typography.Text>
      <Typography.Paragraph
        ellipsis={{ rows: 1, tooltip: f.originalName }}
        style={{ margin: 0, fontSize: 12 }}
      >
        {f.originalName}
      </Typography.Paragraph>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {dayjs(f.createdAt).format('DD.MM.YYYY')} · {sizeText(f.sizeBytes)}
      </Typography.Text>
      {f.note && (
        <Typography.Paragraph
          type="secondary"
          ellipsis={{ rows: 2, tooltip: f.note }}
          style={{ margin: 0, fontSize: 12 }}
        >
          {f.note}
        </Typography.Paragraph>
      )}
      {canDelete && (
        <Popconfirm
          title="Fayl o'chirilsinmi?"
          description="Kartadan olinadi (arxivda saqlanadi)."
          okText="O'chirish"
          okButtonProps={{ danger: true }}
          cancelText="Yopish"
          onConfirm={() =>
            remove.mutateAsync(f.id).catch((e: unknown) => message.error(getErrorMessage(e)))
          }
        >
          <Button type="link" danger size="small" icon={<DeleteOutlined />} style={{ padding: 0 }}>
            O'chirish
          </Button>
        </Popconfirm>
      )}
    </div>
  );

  return (
    <Flex vertical gap={16}>
      {/* Ruxsat tekshiruvi o'tgandan keyingina (403 da yuklash maydoni ko'rsatilmaydi) */}
      {files.isSuccess && (
        <Card size="small" title="Fayl yuklash">
          <Flex gap={12} wrap style={{ marginBottom: 12 }}>
            <Segmented
              value={kind}
              onChange={(v) => setKind(v as FileKind)}
              options={(['XRAY', 'PHOTO', 'DOCUMENT'] as FileKind[]).map((k) => ({
                value: k,
                label: FILE_KIND_MAP[k].label,
              }))}
            />
            <Input
              placeholder="Izoh (ixtiyoriy)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              style={{ flex: 1, minWidth: 200 }}
            />
          </Flex>
          <Upload.Dragger
            accept={ACCEPTED_FILES}
            multiple={false}
            showUploadList={false}
            disabled={upload.isPending}
            beforeUpload={(file) => {
              if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
                message.error(`Fayl ${MAX_UPLOAD_MB} MB dan katta — yuborilmadi`);
                return Upload.LIST_IGNORE;
              }
              return true;
            }}
            customRequest={async ({ file, onSuccess, onError }) => {
              setProgress(0);
              try {
                const res = await upload.mutateAsync({
                  file: file as File,
                  kind,
                  note,
                  onProgress: setProgress,
                });
                onSuccess?.(res);
                setNote('');
                message.success('Fayl yuklandi');
              } catch (e) {
                onError?.(e as Error);
                message.error(getErrorMessage(e));
              } finally {
                setProgress(null);
              }
            }}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">Faylni shu yerga tashlang yoki bosing</p>
            <p className="ant-upload-hint">JPEG, PNG, WEBP yoki PDF, {MAX_UPLOAD_MB} MB gacha</p>
          </Upload.Dragger>
          {progress !== null && (
            <Progress percent={progress} size="small" style={{ marginTop: 8 }} />
          )}
        </Card>
      )}

      <TabState query={files}>
        {() =>
          files.data?.length ? (
            <>
              {images.length > 0 && (
                <Image.PreviewGroup>
                  <Flex gap={16} wrap>
                    {images.map((f) => (
                      <Flex key={f.id} vertical gap={6}>
                        <Thumb file={f} />
                        {meta(f)}
                      </Flex>
                    ))}
                  </Flex>
                </Image.PreviewGroup>
              )}
              {docs.length > 0 && (
                <Flex gap={16} wrap>
                  {docs.map((f) => (
                    <Flex key={f.id} vertical gap={6}>
                      <Button
                        onClick={() => openPdf(f)}
                        style={{ width: 160, height: 120 }}
                        icon={
                          <FilePdfOutlined
                            style={{ fontSize: 32, color: 'var(--ant-color-error)' }}
                          />
                        }
                        aria-label={`${f.originalName} ni ochish`}
                      />
                      {meta(f)}
                    </Flex>
                  ))}
                </Flex>
              )}
            </>
          ) : (
            <Empty description="Fayllar yo'q" />
          )
        }
      </TabState>
    </Flex>
  );
}
