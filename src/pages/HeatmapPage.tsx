import PageShell from '@/components/PageShell';
import IndicesHeatmap from '@/components/IndicesHeatmap';

const HeatmapPage = () => (
  <PageShell
    eyebrow="Breadth"
    title="Index heatmap"
    sub="Day change for the headline NIFTY indices and sectoral indices, from the same free feed as the rest of the site."
  >
    <div className="premium-card p-4">
      <IndicesHeatmap />
    </div>
  </PageShell>
);

export default HeatmapPage;
