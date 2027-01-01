import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { TagsService } from "./tags.service";

describe("TagsService", () => {
  it("loads the tags", () => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    const http = TestBed.inject(HttpTestingController);
    const onNext = jasmine.createSpy("onNext");
    TestBed.inject(TagsService).getAll().subscribe(onNext);
    http
      .expectOne({ method: "GET", url: "/tags" })
      .flush({ tags: ["news", "web design"] });

    expect(onNext).toHaveBeenCalledOnceWith(["news", "web design"]);
    http.verify();
  });
});
