/**
 * Translates between the Co-Create API (api/src/co-create) and the shapes the admin
 * screens render (co-create.models.ts). The API uses its own enum values and a
 * section1..section5 detail layout; the UI uses the creator form's values and `data.s1..s4`.
 */
import { API_CONTENT, API_COVERS, API_DURATION, API_REVIEW_DAYS } from '../pages/co-create/co-create.logic';
import { CoCreateDecision, CoCreateDetail, CoCreateFileRef, CoCreateListPage, CoCreateStatus, MyCoCreateRequest } from './co-create.models';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw API JSON
type Rec = any;

const invert = <K extends string | number>(m: Record<K, string>) =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => [v, k])) as Record<string, string>;
const FORM_COVERS = invert(API_COVERS);
const FORM_DURATION = invert(API_DURATION);
const FORM_CONTENT = invert(API_CONTENT);
const FORM_REVIEW_DAYS = invert(API_REVIEW_DAYS);
const back = (m: Record<string, string>, v: Rec): Rec => (typeof v === 'string' ? (m[v] ?? v) : v);
const yn = (v: unknown) => (v === true ? 'yes' : v === false ? 'no' : '');

const STATUS_FROM_API: Record<string, CoCreateStatus> = {
  pending_review: 'sent_to_v_team',
  approved: 'approved',
  modified: 'approved_with_changes',
  declined: 'declined',
};
const STATUS_TO_API: Record<string, string> = invert(STATUS_FROM_API);
export const statusFromApi = (s: string): CoCreateStatus => STATUS_FROM_API[s] ?? (s as CoCreateStatus);
export const statusToApi = (s: string | undefined) => (s ? (STATUS_TO_API[s] ?? s) : s);

export const DECISION_TO_API: Record<CoCreateDecision, string> = {
  approve: 'approved',
  approve_with_changes: 'modified',
  decline: 'declined',
};

const fileRef = (f: Rec | null | undefined): CoCreateFileRef | null => (f ? { id: f.id, name: f.originalName ?? f.name } : null);

export function listFromApi(res: Rec): CoCreateListPage {
  return {
    ...res,
    items: (res.items ?? []).map((r: Rec) => ({
      ...r,
      product: r.product ?? r.vivoProduct,
      status: statusFromApi(r.status),
      flags: r.flags ?? [],
    })),
  } as CoCreateListPage;
}

export const mineFromApi = (rows: Rec[]): MyCoCreateRequest[] => rows.map((r) => ({ ...r, status: statusFromApi(r.status) }) as MyCoCreateRequest);

export function summaryFromApi(res: Rec): { pending: number } {
  return { pending: res.pending ?? res.counts?.pending_review ?? 0 };
}

export function detailFromApi(r: Rec): CoCreateDetail {
  if (r.data) return r as CoCreateDetail; // already in UI shape
  const s1 = r.section1 ?? {};
  const s2 = r.section2 ?? {};
  const s3 = r.section3 ?? {};
  const s4 = r.section4 ?? {};
  const s5 = r.section5;
  const breakdown: Rec = s3.deliverablesBreakdown ?? {};
  const paid = s2.paid;
  const borrow = s2.borrow;
  const gift = s2.gifted;

  return {
    id: r.id,
    status: statusFromApi(r.status),
    flags: r.flags ?? [],
    submittedAt: r.submittedAt,
    decidedAt: r.review?.reviewedAt ?? null,
    decisionNote: r.review?.decisionNote ?? null,
    creator: r.creator ?? { name: '' },
    data: {
      s1: { title: s1.title, idea: s1.ideaDescription, product: s1.vivoProduct, supportType: s1.supportType },
      s2: {
        a: paid
          ? {
              fee: paid.feeAmountInr,
              covers: (paid.feeCovers ?? []).map((c: string) => back(FORM_COVERS, c)),
              otherCosts: paid.feeOtherItems ?? undefined,
              why: paid.feeJustification,
              milestone: paid.paymentMilestone,
              gstRegistered: yn(paid.gstRegistered),
              gstNumber: paid.gstNumber ?? undefined,
            }
          : undefined,
        b: borrow
          ? {
              product: borrow.product,
              variant: borrow.variant,
              why: borrow.variantReason,
              units: borrow.units,
              duration: back(FORM_DURATION, borrow.duration),
              location: borrow.locationType,
              locationDetails: borrow.locations ?? undefined,
              returnCommitment: borrow.returnCommitment === true,
            }
          : undefined,
        c: gift
          ? {
              product: gift.product,
              variant: gift.variant,
              why: gift.variantReason,
              units: gift.units,
              unitsReason: gift.multiUnitReason ?? undefined,
            }
          : undefined,
      },
      s3: {
        contentTypes: (s3.contentTypes ?? []).map((t: string) => back(FORM_CONTENT, t)),
        otherType: s3.contentTypeOther ?? undefined,
        counts: Object.fromEntries(Object.entries(breakdown).map(([k, v]) => [back(FORM_CONTENT, k), v])),
        featured: s3.productVisibility,
        concept: s3.contentConcept,
        tag: yn(s3.willTag),
        noTagReason: s3.noTagReason ?? undefined,
        shootDate: s3.shootDate,
        postDate: s3.postingDate,
        reviewBefore: yn(s3.submitForReview),
        reviewAck: s3.reviewReconfirmed ?? undefined,
        reviewDays: s3.reviewDaysBefore ? Number(FORM_REVIEW_DAYS[s3.reviewDaysBefore]) || undefined : undefined,
      },
      s4: {
        platform: s4.primaryPlatform,
        reach: s4.estimatedReach,
        competing: yn(s4.competingBrandActive),
        competingDetails: s4.competingBrandDetails ?? undefined,
      },
    },
    files: { ideaDoc: fileRef(s1.ideaDoc), gstProforma: fileRef(s5?.gstProforma) },
    bank: s5
      ? {
          holder: s5.accountHolderName,
          bankName: s5.bankName,
          accountLast4: String(s5.accountNumberMasked ?? '').slice(-4),
          ifsc: s5.ifsc,
          accountType: s5.accountType,
          upi: s5.upiId ?? null,
        }
      : null,
    history: (r.history ?? []).map((h: Rec) => ({
      status: statusFromApi(h.to ?? h.status),
      note: h.note ?? null,
      at: h.at,
      by: h.actorName ?? h.by ?? null,
    })),
  };
}
