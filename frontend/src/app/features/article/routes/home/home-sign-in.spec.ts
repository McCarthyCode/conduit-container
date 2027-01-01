import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
} from "@angular/router";
import { of } from "rxjs";
import { UserService } from "../../../../core/services/user.service";
import HomeComponent from "./home.component";

describe("Your Feed without a signed-in user", () => {
  let http: HttpTestingController;
  let navigate: jasmine.Spy;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({})),
            queryParamMap: of(convertToParamMap({ feed: "following" })),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), "navigate");
  });

  afterEach(() => localStorage.clear());

  const open = () => TestBed.createComponent(HomeComponent).detectChanges();
  // Replaces the address, or the back button would lead straight here again.
  const expectSignInPage = () =>
    expect(navigate).toHaveBeenCalledOnceWith(["/login"], { replaceUrl: true });

  it("opens the sign-in page, and doesn't ask for the feed", () => {
    open();

    expectSignInPage();
    http.expectNone((request) => request.url === "/articles/feed");
  });

  it("opens the sign-in page when the user signs out", () => {
    const userService = TestBed.inject(UserService);
    userService.setAuth({
      email: "ann@example.com",
      token: "ann-token",
      username: "ann",
      bio: "",
      image: null,
    });
    open();
    expect(navigate).not.toHaveBeenCalled();

    userService.purgeAuth();
    expectSignInPage();
  });
});
