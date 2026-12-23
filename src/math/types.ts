// 投票值採 agree=1 / disagree=-1 / pass=0（與 red-dwarf 相同；
// 注意官方 polis 資料庫的原始編碼相反，agree 是 -1）。
export type VoteValue = -1 | 0 | 1;

export interface VoteRow {
  pid: string;
  sid: number;
  value: VoteValue;
}

export interface StatementStat {
  sid: number;
  agrees: number;
  disagrees: number;
  passes: number;
  seen: number;
}

export interface RepresentativeStatement {
  sid: number;
  direction: "agree" | "disagree";
  /** 該群對此陳述投出此方向的估計機率（含 pseudocount） */
  prob: number;
  probTest: number;
  /** 群內機率 / 群外機率 */
  repness: number;
  repnessTest: number;
  metric: number;
  nSuccess: number;
  nSeen: number;
}

export interface GroupResult {
  id: number;
  label: string;
  size: number;
  center: [number, number];
  representative: RepresentativeStatement[];
  /** 排在 representative 之後、但與最後一則同分的陳述；舊版快取為 undefined */
  representativeTied?: RepresentativeStatement[];
  /**
   * 該群在各陳述上的投票統計（納入分群之參與者）。
   * 公開版只含通過 k-匿名規則的格子（群 >= k、格 seen >= k、餘數 0 或 >= k），見 pipeline.privacySafeMathResult。
   */
  statementStats?: StatementStat[];
  /** 公開版：此群人數低於 k-匿名下限，statementStats 與 representative 已遮蔽 */
  statsRedacted?: boolean;
}

export interface ConsensusStatement {
  sid: number;
  direction: "agree" | "disagree";
  /** 全體（納入分群者）投出此方向的估計機率 */
  prob: number;
  probTest: number;
  /** 各群機率的乘積（group-aware consensus metric） */
  metric: number;
  /** 可報告群（size >= 3）皆滿足 seen >= 3 時，各可報告群偽機率 (succ+1)/(seen+2) 之最小值；僅依入圖者計算，不洩漏未分群餘數。條件未達為 null，舊版快取為 undefined。 */
  minGroupProb?: number | null;
}

export interface OpinionPoint {
  x: number;
  y: number;
  group: number;
}

export interface PcaModel {
  sids: number[];
  colMeans: number[];
  comp1: number[];
  comp2: number[];
  groupCenters: [number, number][];
}

export interface BridgingStatement {
  sid: number;
  /** 扣掉立場軸之後的同意程度；越高越像跨立場都能接受的橋 */
  score: number;
  /** 極化度 0..1：這句話有多依賴立場軸 */
  polarity: number;
  seen: number;
  agrees: number;
  disagrees: number;
}

export interface BridgingResult {
  method: "matrix-factorization-1d";
  nParticipants: number;
  minSeen: number;
  iterations: number;
  statements: BridgingStatement[];
}

export type DiverseTensionPolarity = "agree" | "disagree";

export interface DiverseTensionStance {
  sid: number;
  direction: DiverseTensionPolarity;
  /** 採此立場的入圖參與者人數 */
  supportCount: number;
  /** 採此立場者占全體入圖參與者的比例（0..1） */
  supportShare: number;
  /** 在此順位首次額外涵蓋到的入圖參與者人數 */
  newlyCovered: number;
  seen: number;
  agrees: number;
  disagrees: number;
  passes: number;
}

export interface DiverseTensionsResult {
  method: "diverse-bjr-bipolar";
  targetK: number;
  epsilon: number;
  nParticipants: number;
  minSeen: number;
  coveredCount: number;
  coverageRatio: number;
  minPairwiseDistance: number | null;
  stances: DiverseTensionStance[];
}

export interface MathResult {
  computedAt: number;
  nParticipantsTotal: number;
  nParticipantsClustered: number;
  nVotes: number;
  nStatements: number;
  inclusionThreshold: number;
  k: number;
  silhouette: number | null;
  points: OpinionPoint[];
  groups: GroupResult[];
  consensus: {
    agree: ConsensusStatement[];
    disagree: ConsensusStatement[];
    /** 排在各方向前五則之後、但與第五則同分的陳述；舊版快取為 undefined */
    tied?: { agree: ConsensusStatement[]; disagree: ConsensusStatement[] };
  };
  statementStats: StatementStat[];
  /** 橋接排序（Community Notes／Agora 式），只有陳述層級的彙整；納入分群者不足 4 人時為 null */
  bridging?: BridgingResult | null;
  /** DiverseBJR 雙極多元張力光譜；納入分群者不足 4 人或無符合分歧陳述時為 null */
  diverseTensions?: DiverseTensionsResult | null;
  /** Public linear PCA projection + group centers for 1st-vote live participant placement */
  pcaModel?: PcaModel;
}

export interface PipelineOutput {
  publicResult: MathResult;
  /** pid → 該參與者在意見地圖上的座標與群。只留在 DO 內，不進公開快取。 */
  pidPoints: Record<string, OpinionPoint>;
}
