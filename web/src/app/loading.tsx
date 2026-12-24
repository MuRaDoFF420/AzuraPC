import { ContentState } from "@/components/ui/content-state";

export default function Loading() {
  return <div className="route-state"><ContentState kind="loading" title="Səhifə açılır" description="Bir az gözlə, səhifə hazırlanır." /></div>;
}
