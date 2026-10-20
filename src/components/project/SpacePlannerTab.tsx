import { FloorMapEditor } from "@/components/floormap/FloorMapEditor";

interface SpacePlannerTabProps {
  projectId: string;
  projectName?: string;
  onBack?: () => void;
  backLabel?: string;
  isReadOnly?: boolean;
  isDemo?: boolean;
}

const SpacePlannerTab = ({ projectId, projectName, onBack, backLabel, isReadOnly, isDemo }: SpacePlannerTabProps) => {
  return <FloorMapEditor projectId={projectId} projectName={projectName} onBack={onBack} backLabel={backLabel} isReadOnly={isReadOnly} isDemo={isDemo} />;
};

export default SpacePlannerTab;
