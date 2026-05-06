import { UploadForm } from "@/components/admin/UploadForm";

export const metadata = {
  title: "Admin Upload",
};

export default function AdminUploadPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold text-gray-900">Upload Photo</h1>
      <p className="text-sm text-gray-600">Upload a new image and metadata to your portfolio.</p>
      <UploadForm />
    </section>
  );
}
