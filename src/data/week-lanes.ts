export interface LaneSlot {
  lane: number;
  lanes: number;
}

interface TimedItem {
  id: string;
  startTime: string;
  endTime: string;
}

function minutes(time: string): number {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

/**
 * Places overlapping classes of one day side by side in the week grid.
 * Classes that overlap form a cluster; each takes the first lane that is free at its start,
 * and every class of the cluster is drawn at 1 / (lanes of the cluster) of the column width.
 */
export function dayLanes(items: TimedItem[]): Record<string, LaneSlot> {
  const sorted = [...items].sort((a, b) => minutes(a.startTime) - minutes(b.startTime));
  const result: Record<string, LaneSlot> = {};
  let cluster: { id: string; lane: number }[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;

  const closeCluster = () => {
    for (const member of cluster) {
      result[member.id] = { lane: member.lane, lanes: laneEnds.length };
    }
    cluster = [];
    laneEnds = [];
  };

  for (const item of sorted) {
    const start = minutes(item.startTime);
    const end = minutes(item.endTime);
    if (cluster.length > 0 && start >= clusterEnd) {
      closeCluster();
    }
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(end);
    } else {
      laneEnds[lane] = end;
    }
    cluster.push({ id: item.id, lane });
    clusterEnd = Math.max(cluster.length === 1 ? end : clusterEnd, end);
  }
  closeCluster();
  return result;
}
