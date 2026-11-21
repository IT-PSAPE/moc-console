export class CreatedRecordReviewError extends Error {
  readonly reviewHref: string
  readonly reviewTitle: string

  constructor(message: string, reviewHref: string, reviewTitle = 'Already created with different details') {
    super(message)
    this.name = 'CreatedRecordReviewError'
    this.reviewHref = reviewHref
    this.reviewTitle = reviewTitle
  }

  get feedback(): { title: string; reviewHref: string } { return { title: this.reviewTitle, reviewHref: this.reviewHref } }
}
