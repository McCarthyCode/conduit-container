import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Observable } from "rxjs";
import { Profile } from "../models/profile.model";
import { ProfileService } from "./profile.service";

describe("ProfileService", () => {
  const ann = { username: "ann", bio: "Hi", image: null, following: true };

  const calls: {
    name: string;
    call: (service: ProfileService) => Observable<Profile>;
    method: string;
    url: string;
  }[] = [
    {
      name: "loads a profile",
      call: (service) => service.get("ann"),
      method: "GET",
      url: "/profiles/ann",
    },
    {
      name: "follows a user",
      call: (service) => service.follow("ann"),
      method: "POST",
      url: "/profiles/ann/follow",
    },
    {
      name: "unfollows a user",
      call: (service) => service.unfollow("ann"),
      method: "DELETE",
      url: "/profiles/ann/follow",
    },
  ];

  for (const { name, call, method, url } of calls) {
    it(`${name}, and returns the profile`, () => {
      TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
      const http = TestBed.inject(HttpTestingController);
      const onNext = jasmine.createSpy("onNext");
      call(TestBed.inject(ProfileService)).subscribe(onNext);
      http.expectOne({ method, url }).flush({ profile: ann });

      expect(onNext).toHaveBeenCalledOnceWith(ann);
      http.verify();
    });
  }
});
