import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ListErrorsComponent } from "./list-errors.component";

describe("ListErrorsComponent", () => {
  let fixture: ComponentFixture<ListErrorsComponent>;

  beforeEach(() => (fixture = TestBed.createComponent(ListErrorsComponent)));

  // The API sends a list of messages for each field.
  function show(errors: { [key: string]: string[] } | null): string[] {
    fixture.componentRef.setInput("errors", errors && { errors });
    fixture.detectChanges();
    const found = fixture.nativeElement.querySelectorAll(".error-messages li");
    return Array.from<HTMLElement>(found).map((el) => el.innerText.trim());
  }

  it("shows each field's name and message", () => {
    expect(
      show({ email: ["can't be blank"], username: ["has already been taken"] }),
    ).toEqual(["email can't be blank", "username has already been taken"]);
  });

  it("removes the messages when there are no errors left", () => {
    show({ email: ["can't be blank"] });
    expect(show({})).toEqual([]);

    show({ email: ["can't be blank"] });
    expect(show(null)).toEqual([]);
  });
});
